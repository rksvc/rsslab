package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"rsslab/parser"
	"rsslab/storage"
	"rsslab/utils"
	"slices"
	"sync"
	"time"
)

type xUser struct {
	ScreenName string `json:"screen_name"`
	Name       string `json:"name"`
	AvatarURL  string `json:"avatar_url"`
}

type xStatus struct {
	Type             string `json:"type"`
	Message          string `json:"message"`
	ID               string `json:"id"`
	Text             string `json:"text"`
	Author           xUser  `json:"author"`
	Replies          int    `json:"replies"`
	Reposts          int    `json:"reposts"`
	Likes            int    `json:"likes"`
	Views            int    `json:"views"`
	CreatedTimestamp int64  `json:"created_timestamp"`
	Media            struct {
		All []struct {
			URL          string `json:"url"`
			ThumbnailUrl string `json:"thumbnail_url"`
			Type         string `json:"type"`
			Publisher    *xUser `json:"publisher,omitempty"`
		} `json:"all"`
	} `json:"media"`
	Quote *xStatus `json:"quote"`
}

type xThread struct {
	Code    int       `json:"code"`
	Message string    `json:"message"`
	Thread  []xStatus `json:"thread"`
}

func (s *Server) updateUserTweets(id string) error {
	req, err := http.NewRequest(http.MethodGet, fmt.Sprintf("https://nitter.cf/%s/with_replies/rss", id), nil)
	if err != nil {
		return err
	}
	resp, err := s.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if utils.IsErrorResponse(resp.StatusCode) {
		return utils.ResponseError(resp)
	}
	feed, err := parser.Parse(resp.Body, "", "utf-8")
	if err != nil {
		return err
	}

	var wg sync.WaitGroup
	threads := make([][]storage.XStatus, len(feed.Items))
	errs := make([]error, len(feed.Items))
	for i, item := range feed.Items {
		// pinned tweet
		if i == 0 && len(feed.Items) > 1 && item.Date.Before(*feed.Items[1].Date) {
			continue
		}

		f := func() error {
			url := "https://api.fxtwitter.com/2/thread/" + item.GUID
			req, err := http.NewRequest(http.MethodGet, url, nil)
			if err != nil {
				return err
			}
			resp, err := s.client.Do(req)
			if err != nil {
				return err
			}
			var thread xThread
			err = json.NewDecoder(resp.Body).Decode(&thread)
			resp.Body.Close()
			if err != nil {
				return err
			}
			switch thread.Code {
			case 400:
				return fmt.Errorf("get thread %s: %s", item.GUID, thread.Message)
			case 401:
				return fmt.Errorf("get thread %s: private or unavailable", item.GUID)
			case 404:
				return fmt.Errorf("get thread %s: not found", item.GUID)
			case 500:
				return fmt.Errorf("get thread %s: server or upstream failure", item.GUID)
			}

			tweets := make([]storage.XStatus, 0, len(thread.Thread))
			for i, tweet := range thread.Thread {
				var replyingTo *string
				if i > 0 {
					replyingTo = &thread.Thread[i-1].ID
				}
				tweets, err = appendTweet(tweets, tweet, replyingTo)
				if err != nil {
					return err
				}
			}
			threads[i] = tweets
			return nil
		}
		wg.Go(func() {
			errs[i] = f()
		})
	}
	wg.Wait()
	if err = errors.Join(errs...); err != nil {
		return err
	}
	return s.db.CreateTweets(slices.Concat(threads...))
}

func appendTweet(tweets []storage.XStatus, status xStatus, replyingTo *string) ([]storage.XStatus, error) {
	if status.Type == "tombstone" {
		return append(tweets, storage.XStatus{
			Id:         status.ID,
			Text:       status.Message,
			ReplyingTo: replyingTo,
		}), nil
	}

	t := storage.XStatus{
		Id: status.ID,
		Author: &storage.XUser{
			Id:        status.Author.ScreenName,
			Name:      status.Author.Name,
			AvatarUrl: status.Author.AvatarURL,
		},
		Text:       status.Text,
		Replies:    status.Replies,
		Reposts:    status.Reposts,
		Likes:      status.Likes,
		Views:      status.Views,
		CreatedAt:  time.Unix(status.CreatedTimestamp, 0),
		ReplyingTo: replyingTo,
	}
	if len(status.Media.All) > 0 {
		media, err := json.Marshal(status.Media.All)
		if err != nil {
			return nil, err
		}
		t.Media = new(json.RawMessage(media))
	}
	if status.Quote != nil {
		t.Quote = &status.Quote.ID
		var err error
		tweets, err = appendTweet(tweets, *status.Quote, nil)
		if err != nil {
			return nil, err
		}
	}
	return append(tweets, t), nil
}
