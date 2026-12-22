package storage

import (
	"encoding/json"
	"fmt"
	"log"
	"slices"
	"time"
)

type XUser struct {
	Id        string `json:"id"`
	Name      string `json:"name"`
	AvatarUrl string `json:"avatar_url"`
}

type XStatus struct {
	Id         string
	Author     *XUser
	Quote      *string
	Text       string
	Replies    int
	Reposts    int
	Likes      int
	Views      int
	CreatedAt  time.Time
	ReplyingTo *string
	Media      *json.RawMessage
}

func (s *Storage) ListXUsers() ([]XUser, error) {
	rows, err := s.db.Query(`
		select id, name, avatar_url
		from x_users where subscribed = true
		order by id
	`)
	if err != nil {
		return nil, newError(err)
	}

	result := make([]XUser, 0)
	for rows.Next() {
		var u XUser
		err = rows.Scan(&u.Id, &u.Name, &u.AvatarUrl)
		if err != nil {
			return nil, newError(err)
		}
		result = append(result, u)
	}
	if err = rows.Err(); err != nil {
		return nil, newError(err)
	}
	return result, nil
}

func (s *Storage) XState() (map[string]FeedState, error) {
	rows, err := s.db.Query(`
		select id, last_refreshed, error
		from x_users where subscribed = true
	`)
	if err != nil {
		return nil, newError(err)
	}

	result := make(map[string]FeedState)
	for rows.Next() {
		var id string
		var s FeedState
		if err = rows.Scan(&id, &s.LastRefreshed, &s.Error); err != nil {
			return nil, newError(err)
		}
		result[id] = s
	}
	if err = rows.Err(); err != nil {
		return nil, newError(err)
	}
	return result, nil
}

func (s *Storage) CreateXUser(id string) error {
	_, err := s.db.Exec(`
		insert into x_users (id, subscribed) values (?, true)
		on conflict (id) do update set subscribed = true`, id)
	if err != nil {
		return newError(err)
	}
	return nil
}

func (s *Storage) SetXUserError(id string, lastError error) error {
	var v any
	if lastError != nil {
		v = lastError.Error()
	}
	_, err := s.db.Exec(`update x_users set error = ? where id = ?`, v, id)
	if err != nil {
		return newError(err)
	}
	return nil
}

func (s *Storage) DeleteXUser(id string) error {
	_, err := s.db.Exec(`update x_users set subscribed = false where id = ?`, id)
	if err != nil {
		return newError(err)
	}
	return nil
}

func (s *Storage) CreateTweets(tweets []XStatus) error {
	tx, err := s.db.Begin()
	if err != nil {
		return newError(err)
	}
	for _, tweet := range tweets {
		var author *string
		if tweet.Author != nil {
			_, err = tx.Exec(`
				insert into x_users (id, name, avatar_url, subscribed)
				values (?, ?, ?, false) on conflict (id)
				do update set name = ?, avatar_url = ?`,
				tweet.Author.Id, tweet.Author.Name, tweet.Author.AvatarUrl,
				tweet.Author.Name, tweet.Author.AvatarUrl,
			)
			if err != nil {
				if err := tx.Rollback(); err != nil {
					log.Print(err)
				}
				return newError(err)
			}
			author = &tweet.Author.Id
		}

		_, err = tx.Exec(`
			replace into tweets (
				id, author, quote, text, replies, reposts,
				likes, views, created_at, replying_to, media
			)
			values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			tweet.Id, author, tweet.Quote, tweet.Text, tweet.Replies, tweet.Reposts,
			tweet.Likes, tweet.Views, tweet.CreatedAt.UTC(), tweet.ReplyingTo, tweet.Media,
		)
		if err != nil {
			if err := tx.Rollback(); err != nil {
				log.Print(err)
			}
			return newError(err)
		}
	}

	err = tx.Commit()
	if err != nil {
		return newError(err)
	}
	return nil
}

type Tweet struct {
	Id         string           `json:"id"`
	Author     XUser            `json:"author,omitzero"`
	Quote      *Tweet           `json:"quote,omitempty"`
	Text       string           `json:"text"`
	Replies    int              `json:"replies"`
	Reposts    int              `json:"reposts"`
	Likes      int              `json:"likes"`
	Views      int              `json:"views"`
	CreatedAt  time.Time        `json:"created_at"`
	ReplyingTo *string          `json:"-"`
	Media      *json.RawMessage `json:"media,omitempty"`
}

func (s *Storage) ListTweets(id *string) ([][]Tweet, error) {
	threads := make([][]Tweet, 0)
	seen := make(map[string]struct{})

	var cond string
	var args []any
	if id == nil {
		cond = "author in (select id from x_users where subscribed = true)"
	} else {
		cond = "author = ?"
		args = append(args, *id)
	}
	rows, err := s.db.Query(fmt.Sprintf(`
		select
			tweets.id, ifnull(x_users.id, ''),
			ifnull(name, ''), ifnull(avatar_url, ''),
			quote, text, replies, reposts, likes,
			views, created_at, replying_to, media
		from tweets
		left join x_users on author = x_users.id
		where %s
		order by created_at desc
	`, cond), args...)
	if err != nil {
		return nil, newError(err)
	}
	for rows.Next() {
		var tweet Tweet
		var quote *string
		err = rows.Scan(
			&tweet.Id, &tweet.Author.Id, &tweet.Author.Name, &tweet.Author.AvatarUrl,
			&quote, &tweet.Text, &tweet.Replies, &tweet.Reposts, &tweet.Likes,
			&tweet.Views, &tweet.CreatedAt, &tweet.ReplyingTo, &tweet.Media,
		)
		if err != nil {
			return nil, newError(err)
		}
		if _, ok := seen[tweet.Id]; ok {
			continue
		}

		if quote != nil {
			tweet.Quote = new(Tweet)
			err = s.getTweet(*quote, tweet.Quote)
			if err != nil {
				return nil, newError(err)
			}
		}

		seen[tweet.Id] = struct{}{}
		thread := []Tweet{tweet}
		replyingTo := tweet.ReplyingTo
		for replyingTo != nil {
			var tweet Tweet
			err = s.getTweet(*replyingTo, &tweet)
			if err != nil {
				return nil, newError(err)
			}
			seen[tweet.Id] = struct{}{}
			thread = append(thread, tweet)
			replyingTo = tweet.ReplyingTo
		}
		slices.Reverse(thread)

		threads = append(threads, thread)
	}
	if err = rows.Err(); err != nil {
		return nil, newError(err)
	}

	return threads, nil
}

func (s *Storage) getTweet(id string, tweet *Tweet) error {
	var quote *string
	err := s.db.QueryRow(`
		select
			tweets.id, ifnull(x_users.id, ''),
			ifnull(name, ''), ifnull(avatar_url, ''),
			quote, text, replies, reposts, likes,
			views, created_at, replying_to, media
		from tweets
		left join x_users on author = x_users.id
		where tweets.id = ?
	`, id).Scan(
		&tweet.Id, &tweet.Author.Id, &tweet.Author.Name, &tweet.Author.AvatarUrl,
		&quote, &tweet.Text, &tweet.Replies, &tweet.Reposts, &tweet.Likes,
		&tweet.Views, &tweet.CreatedAt, &tweet.ReplyingTo, &tweet.Media,
	)
	if err != nil {
		return err
	}
	if quote != nil {
		tweet.Quote = new(Tweet)
		return s.getTweet(*quote, tweet.Quote)
	}
	return nil
}
