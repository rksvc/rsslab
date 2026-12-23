package server

import (
	"bytes"
	"embed"
	"encoding/json"
	"encoding/xml"
	"errors"
	"io"
	"io/fs"
	"log"
	"mime"
	"net/http"
	"path"
	"rsslab/parser"
	"rsslab/storage"
	"rsslab/utils"
	"strconv"
	"strings"
	"time"

	"golang.org/x/net/html/charset"
)

type dict = map[string]any

//go:embed dist
var assets embed.FS

func (s *Server) handleIndex(w http.ResponseWriter, r *http.Request) {
	p := strings.TrimLeft(r.URL.Path, "/")
	if p == "" {
		p = "index.html"
	}
	if p == "index.html" {
		if theme, err := s.db.GetSettingInt(storage.THEME); err == nil {
			var t []byte
			if theme != nil {
				t = []byte(strconv.Itoa(int(*theme)))
			}
			b, _ := assets.ReadFile(path.Join("dist", p))
			w.Header().Set("Content-Type", mime.TypeByExtension(path.Ext(p)))
			w.Write(bytes.Replace(b, []byte("%THEME%"), t, 1))
		} else {
			w.WriteHeader(http.StatusInternalServerError)
			w.Write(utils.StringToBytes(err.Error()))
		}
	} else if f, err := assets.Open(path.Join("dist", p+".gz")); err == nil {
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Set("Content-Type", mime.TypeByExtension(path.Ext(p)))
		w.Header().Set("Cache-Control", "max-age=31536000") // 1 year
		io.Copy(w, f)
	} else if errors.Is(err, fs.ErrNotExist) {
		http.NotFound(w, r)
	} else {
		log.Print(err)
	}
}

func (s *Server) handleStatus(c context) error {
	state, err := s.db.FeedState()
	if err != nil {
		return err
	}
	xState, err := s.db.XState()
	if err != nil {
		return err
	}
	var lastRefreshed int64
	if value, err := s.db.GetSettingInt(storage.LAST_REFRESHED); err != nil {
		return err
	} else if value != nil {
		lastRefreshed = *value
	}
	return c.JSON(dict{
		"state":          state,
		"x_state":        xState,
		"running":        s.pending.Load(),
		"last_refreshed": lastRefreshed,
	})
}

func (s *Server) handleFolderList(c context) error {
	folders, err := s.db.ListFolders()
	if err != nil {
		return err
	}
	return c.JSON(folders)
}

func (s *Server) handleFolderCreate(c context) error {
	var body struct {
		Title string `json:"title"`
	}
	if err := c.ParseBody(&body); err != nil {
		return err
	}
	folder, err := s.db.CreateFolder(body.Title)
	if err != nil {
		return err
	}
	return c.JSON(folder)
}

func (s *Server) handleFolderUpdate(c context) error {
	id, err := c.VarInt("id")
	if err != nil {
		return err
	}
	var editor storage.FolderEditor
	if err = c.ParseBody(&editor); err != nil {
		return err
	}
	return s.db.EditFolder(id, editor)
}

func (s *Server) handleFolderDelete(c context) error {
	id, err := c.VarInt("id")
	if err != nil {
		return err
	}
	return s.db.DeleteFolder(id)
}

func (s *Server) handleFolderRefresh(c context) error {
	id, err := c.VarInt("id")
	if err != nil {
		return err
	}
	feeds, err := s.db.GetFeeds(id)
	if err != nil {
		return err
	}
	go s.RefreshFeeds(feeds...)
	return nil
}

func (s *Server) handleFeedList(c context) error {
	feeds, err := s.db.ListFeeds()
	if err != nil {
		return err
	}
	return c.JSON(feeds)
}

func (s *Server) handleFeedCreate(c context) error {
	var body struct {
		Url      string `json:"url"`
		FolderId *int   `json:"folder_id"`
	}
	if err := c.ParseBody(&body); err != nil {
		return err
	}

	var state storage.HTTPState
	rawFeed, err := s.do(body.Url, &state)
	if err != nil {
		return err
	}
	feed, err := s.db.CreateFeed(
		rawFeed.Title,
		rawFeed.SiteURL,
		body.Url,
		body.FolderId,
	)
	if err != nil {
		return err
	}
	s.setFindingIcon(feed.Id)
	go s.FindFeedFavicon(*feed)

	items := convertItems(rawFeed.Items, *feed)
	lastRefreshed := time.Now()
	if err = s.db.CreateItems(items, feed.Id, lastRefreshed, &state); err != nil {
		return err
	}

	feed.LastRefreshed = &lastRefreshed
	return c.JSON(feed)
}

func (s *Server) handleFeedsRefresh(c context) error {
	go s.RefreshAllFeeds()
	return nil
}

func (s *Server) handleFeedHasIcon(c context) error {
	id, err := c.VarInt("id")
	if err != nil {
		return err
	}
	s.iconMu.RLock()
	ch, ok := s.iconFinder[id]
	s.iconMu.RUnlock()
	if ok {
		<-ch
	}

	hasIcon, err := s.db.FeedHasIcon(id)
	if err != nil {
		return err
	} else if hasIcon == nil {
		return c.NotFound()
	}
	return c.JSON(*hasIcon)
}

func (s *Server) handleFeedIcon(c context) error {
	id, err := c.VarInt("id")
	if err != nil {
		return err
	}
	icon, err := s.db.GetFeedIcon(id)
	if err != nil {
		return err
	} else if icon == nil {
		return c.NotFound()
	}

	c.w.Header().Set("Content-Type", http.DetectContentType(icon))
	c.w.Header().Set("Cache-Control", "max-age=31536000") // 1 year
	return c.Write(icon)
}

func (s *Server) handleFeedRefresh(c context) error {
	id, err := c.VarInt("id")
	if err != nil {
		return err
	}
	feed, err := s.db.GetFeed(id)
	if err != nil {
		return err
	} else if feed == nil {
		return c.NotFound()
	}
	go s.RefreshFeeds(*feed)
	return nil
}

func (s *Server) handleFeedUpdate(c context) error {
	id, err := c.VarInt("id")
	if err != nil {
		return err
	}
	var body struct {
		Title    *string `json:"title"`
		FeedLink *string `json:"feed_link"`
		FolderId *int    `json:"folder_id"`
	}
	if err = c.ParseBody(&body); err != nil {
		return err
	}
	editor := storage.FeedEditor{
		Title:    body.Title,
		FeedLink: body.FeedLink,
	}
	if body.FolderId != nil {
		if *body.FolderId < 0 {
			body.FolderId = nil
		}
		editor.FolderId = &body.FolderId
	}
	return s.db.EditFeed(id, editor)
}

func (s *Server) handleFeedDelete(c context) error {
	id, err := c.VarInt("id")
	if err != nil {
		return err
	}
	return s.db.DeleteFeed(id)
}

func (s *Server) handleItemList(c context) error {
	var filter storage.ItemFilter
	if err := c.ParseQuery(&filter); err != nil {
		return err
	}

	const PER_PAGE = 20
	items, err := s.db.ListItems(filter, PER_PAGE+1)
	if err != nil {
		return err
	}
	hasMore := false
	if len(items) > PER_PAGE {
		hasMore = true
		items = items[:PER_PAGE]
	}
	return c.JSON(dict{
		"list":     items,
		"has_more": hasMore,
	})
}

func (s *Server) handleItemRead(c context) error {
	var filter storage.ItemFilter
	if err := c.ParseQuery(&filter); err != nil {
		return err
	}
	return s.db.MarkItemsRead(filter)
}

func (s *Server) handleItem(c context) error {
	id, err := c.VarInt("id")
	if err != nil {
		return err
	}
	item, err := s.db.GetItem(id)
	if err != nil {
		return err
	} else if item == nil {
		return c.NotFound()
	}
	item.Content = sanitize(item.Link, item.Content)
	return c.JSON(item)
}

func (s *Server) handleItemUpdate(c context) error {
	id, err := c.VarInt("id")
	if err != nil {
		return err
	}
	var body struct {
		Status storage.ItemStatus `json:"status"`
	}
	if err = c.ParseBody(&body); err != nil {
		return err
	}
	return s.db.UpdateItemStatus(id, body.Status)
}

func (s *Server) handleSettings(c context) error {
	settings, err := s.db.GetSettings()
	if err != nil {
		return err
	}
	return c.JSON(settings)
}

func (s *Server) handleSettingsUpdate(c context) error {
	var settings map[string]any
	if err := c.ParseBody(&settings); err != nil {
		return err
	}
	for key, val := range settings {
		if err := s.db.UpdateSetting(key, val); err != nil {
			return err
		}
		if key == storage.REFRESH_RATE {
			go s.SetRefreshRate(int64(val.(float64)), nil)
		}
	}
	return nil
}

func (s *Server) handleOPMLImport(c context) error {
	_, fh, err := c.r.FormFile("opml")
	if err != nil {
		return &errBadRequest{err}
	}
	file, err := fh.Open()
	if err != nil {
		return &errBadRequest{err}
	}
	d := xml.NewDecoder(file)
	d.Entity = xml.HTMLEntity
	d.Strict = false
	d.CharsetReader = charset.NewReaderLabel
	var opml parser.OPML
	err = d.Decode(&opml)
	if err != nil {
		return &errBadRequest{err}
	}

	var errs []error
	for _, o := range opml.Outlines {
		if o.IsFolder() {
			title := o.Title
			if title == "" {
				title = o.Title2
			}
			folder, err := s.db.CreateFolder(title)
			if err != nil {
				errs = append(errs, err)
				continue
			}
			for _, o := range o.AllFeeds() {
				f, err := s.db.CreateFeed(o.Title, o.SiteUrl, o.FeedUrl, &folder.Id)
				if err != nil {
					errs = append(errs, err)
					continue
				}
				s.setFindingIcon(f.Id)
			}
		} else {
			f, err := s.db.CreateFeed(o.Title, o.SiteUrl, o.FeedUrl, nil)
			if err != nil {
				errs = append(errs, err)
				continue
			}
			s.setFindingIcon(f.Id)
		}
	}
	if len(errs) > 0 {
		return errors.Join(errs...)
	}

	go s.FindFavicons()
	go s.RefreshAllFeeds()
	return nil
}

func (s *Server) handleOPMLExport(c context) error {
	opml := parser.OPML{
		Version: "1.1",
		Title:   "subscriptions",
	}

	feedsByFolderId := make(map[int][]*storage.Feed)
	feeds, err := s.db.ListFeeds()
	if err != nil {
		return err
	}
	for _, feed := range feeds {
		if feed.FolderId == nil {
			opml.Outlines = append(opml.Outlines, parser.Outline{
				Type:    "rss",
				Title:   feed.Title,
				FeedUrl: feed.FeedLink,
				SiteUrl: feed.Link,
			})
		} else {
			id := *feed.FolderId
			feedsByFolderId[id] = append(feedsByFolderId[id], &feed)
		}
	}

	folders, err := s.db.ListFolders()
	if err != nil {
		return err
	}
	for _, folder := range folders {
		feeds := feedsByFolderId[folder.Id]
		if len(feeds) == 0 {
			continue
		}
		folder := parser.Outline{Title: folder.Title}
		for _, feed := range feeds {
			folder.Outlines = append(folder.Outlines, parser.Outline{
				Type:    "rss",
				Title:   feed.Title,
				FeedUrl: feed.FeedLink,
				SiteUrl: feed.Link,
			})
		}
		opml.Outlines = append(opml.Outlines, folder)
	}

	c.w.Header().Set("Content-Type", "application/xml; charset=utf-8")
	c.w.Header().Set("Content-Disposition", `attachment; filename="subscriptions.opml"`)
	c.Write(utils.StringToBytes(xml.Header))
	e := xml.NewEncoder(c.w)
	e.Indent("", "  ")
	return e.Encode(opml)
}

func (s *Server) handleTransform(c context) error {
	typ := c.r.PathValue("type")
	var state storage.HTTPState
	feed, err := s.do("rsslab://"+typ+"?"+c.r.URL.RawQuery, &state)
	if err != nil {
		return err
	}
	c.w.Header().Set("Content-Type", "application/feed+json; charset=UTF-8")
	return json.NewEncoder(c.w).Encode(feed)
}

func (s *Server) proxy(c context) error {
	var params struct {
		Url     string            `json:"url"`
		Headers map[string]string `json:"headers"`
	}
	if err := c.ParseQuery(&params); err != nil {
		return err
	}

	req, err := http.NewRequest(http.MethodGet, params.Url, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", utils.USER_AGENT)
	for k, v := range params.Headers {
		req.Header.Set(k, v)
	}

	resp, err := s.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if mediaType := resp.Header.Get("Content-Type"); mediaType == "" {
		c.w.Header().Set("Content-Type", "text/plain")
	} else {
		t, params, err := mime.ParseMediaType(mediaType)
		if err != nil {
			return err
		}
		if strings.Contains(t, "json") {
			c.w.Header().Set("Content-Type", mediaType)
		} else {
			c.w.Header().Set("Content-Type", mime.FormatMediaType("text/plain", params))
		}
	}

	_, err = io.Copy(c.w, resp.Body)
	return err
}

func (s *Server) handleXUserList(c context) error {
	users, err := s.db.ListXUsers()
	if err != nil {
		return err
	}
	return c.JSON(users)
}

func (s *Server) handleXUserCreate(c context) error {
	var body struct {
		Id string `json:"id"`
	}
	if err := c.ParseBody(&body); err != nil {
		return err
	}
	if err := s.updateUserTweets(body.Id); err != nil {
		return err
	}
	return s.db.CreateXUser(body.Id)
}

func (s *Server) handleXUserDelete(c context) error {
	return s.db.DeleteXUser(c.r.PathValue("id"))
}

func (s *Server) handleTweetList(c context) error {
	var params struct {
		Id *string `json:"id"`
	}
	if err := c.ParseQuery(&params); err != nil {
		return err
	}
	tweets, err := s.db.ListTweets(params.Id)
	if err != nil {
		return err
	}
	return c.JSON(tweets)
}
