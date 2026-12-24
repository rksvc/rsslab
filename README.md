# RSSLab

A fork of the [yarr](https://github.com/nkanaev/yarr) RSS reader with additional features:

- Building feeds from websites with HTML content using CSS selectors
- Building feeds from websites with JSON content using [JSON paths](https://github.com/tidwall/gjson)
- Building feeds using Lua scripts
- Experimental X/Twitter support

## Usage

Run the executable, click the system tray icon, select "Open".

## Build

```sh
pnpm install
pnpm bundle
go build -tags=sqlite_foreign_keys -trimpath -ldflags='-s -w' # append ' -H=windowsgui' to -ldflags on Windows
```

## Credits

- [yarr](https://github.com/nkanaev/yarr) for RSS reader.
- [fluentui-emoji](https://github.com/microsoft/fluentui-emoji) for icon.
