package rss

import (
    "encoding/json"
    "encoding/xml"
    "fmt"
    "io"
    "log"
    "net/http"
    "net/url"
    "os"
    "path/filepath"
    "regexp"
    "sort"
    "strings"
    "time"

    "github.com/seedmanage/backend/internal/models"
)

// hexHashRe matches a hex string of at least 32 chars, optionally inside <nyaa:infoHash> tags
var hexHashRe = regexp.MustCompile(`(?i)<nyaa:infoHash>\s*([0-9a-f]{32,})\s*</nyaa:infoHash>`)

// extractMagnetsFromText extracts magnet links from text content
func extractMagnetsFromText(text string) []string {
    // Match magnet:?xt=urn:<namespace>:<identifier> followed by any trailing characters (like &tr=, &dn=, etc.)
    var magnets []string
    seen := make(map[string]bool)

    // First, extract infoHash values from <nyaa:infoHash>xxx</nyaa:infoHash>
    for _, match := range hexHashRe.FindAllSubmatch([]byte(text), -1) {
        if len(match) >= 2 {
            hash := strings.ToUpper(string(match[1]))
            magnet := "magnet:?xt=urn:btih:" + hash
            if !seen[magnet] {
                seen[magnet] = true
                magnets = append(magnets, magnet)
            }
        }
    }

    // Then extract standard magnet links
    for {
        idx := strings.Index(text, "magnet:")
        if idx < 0 {
            break
        }
        // Found "magnet:", now scan forward to end of the magnet URI
        start := idx
        end := idx + len("magnet:")
        // Consume the basic format: magnet:?xt=urn:xxx:xxx
        for end < len(text) && !isURICharBoundary(text[end]) {
            end++
        }
        candidate := text[start:end]
        if isMagnetLink(candidate) && !seen[candidate] {
            seen[candidate] = true
            magnets = append(magnets, candidate)
        }
        text = text[end:]
    }
    return magnets
}

// isURICharBoundary returns true if the character is a boundary for a URI.
// A magnet link ends at whitespace, HTML tag markers, quotes, or control chars.
func isURICharBoundary(c byte) bool {
    return c == ' ' || c == '\t' || c == '\n' || c == '\r' ||
        c == '<' || c == '>' || c == '"' || c == '\'' || c == ')' ||
        c == '\x00'
}

// isMagnetLink checks if a string looks like a valid magnet link.
// It must start with "magnet:" and contain "?xt=urn:" somewhere after that.
func isMagnetLink(s string) bool {
    if !strings.HasPrefix(s, "magnet:") {
        return false
    }
    rest := strings.TrimLeft(s[7:], "?")
    if !strings.Contains(rest, "urn:") {
        return false
    }
    // The info hash part (after last colon in the urn) should be at least 16 chars long
    // to filter out false positives
    parts := strings.Split(s, ":")
    if len(parts) < 2 {
        return false
    }
    lastPart := parts[len(parts)-1]
    // Remove trailing non-alphanumeric chars (like punctuation)
    lastPart = strings.TrimRight(lastPart, ".,;:)")
    return len(lastPart) >= 16
}

// extractMagnetsFromItem extracts magnet links from all available fields of an RSS item
func extractMagnetsFromItem(title, link, description, enclosureURL, infoHash string) []string {
    seen := make(map[string]bool)
    var magnets []string

    addMagnets := func(text string) {
        for _, m := range extractMagnetsFromText(text) {
            if !seen[m] {
                seen[m] = true
                magnets = append(magnets, m)
            }
        }
    }

    addMagnets(title)
    addMagnets(description)
    if strings.HasPrefix(link, "magnet:") {
        addMagnets(link)
    }
    if strings.HasPrefix(enclosureURL, "magnet:") {
        addMagnets(enclosureURL)
    }

    // Handle pure infoHash from nyaa:infoHash tag — build a magnet link
    infoHash = strings.TrimSpace(infoHash)
    if infoHash != "" && len(infoHash) >= 32 {
        magnet := "magnet:?xt=urn:btih:" + strings.ToUpper(infoHash)
        if !seen[magnet] {
            seen[magnet] = true
            magnets = append(magnets, magnet)
        }
    }

    return magnets
}

const rsshubScheme = "rsshub://"

// Store handles file-based storage for RSS feeds
type Store struct {
    dir           string
    rsshubBaseURL string
}

// NewStore creates a new RSS store
func NewStore(dir string) (*Store, error) {
    return NewStoreWithRsshub(dir, "")
}

// NewStoreWithRsshub creates a new RSS store with a custom RSSHub base URL
func NewStoreWithRsshub(dir string, rsshubBaseURL string) (*Store, error) {
    absDir, err := filepath.Abs(dir)
    if err != nil {
        return nil, fmt.Errorf("rss: invalid directory: %w", err)
    }
    if err := os.MkdirAll(absDir, 0755); err != nil {
        return nil, fmt.Errorf("rss: failed to create directory: %w", err)
    }
    if rsshubBaseURL == "" {
        rsshubBaseURL = "https://rsshub.app"
    }
    rsshubBaseURL = strings.TrimRight(rsshubBaseURL, "/")
    return &Store{dir: absDir, rsshubBaseURL: rsshubBaseURL}, nil
}

// RsshubBaseURL returns the configured RSSHub base URL
func (s *Store) RsshubBaseURL() string {
    return s.rsshubBaseURL
}

// ResolveURL converts rsshub:// URIs to full HTTP URLs, passes others through
func (s *Store) ResolveURL(rawURL string) string {
    if strings.HasPrefix(rawURL, rsshubScheme) {
        route := strings.TrimPrefix(rawURL, rsshubScheme)
        route = strings.TrimLeft(route, "/")
        return s.rsshubBaseURL + "/" + route
    }
    return rawURL
}

// RssFeedFile is the on-disk format for an RSS feed
type RssFeedFile struct {
    Feed  models.RssFeed  `json:"feed"`
    Items []models.RssItem `json:"items"`
}

// RSS XML structures for parsing
type rssXML struct {
    XMLName xml.Name `xml:"rss"`
    Channel channel  `xml:"channel"`
}

type channel struct {
    Title       string      `xml:"title"`
    Link        string      `xml:"link"`
    Description string      `xml:"description"`
    Items       []rssItemXML `xml:"item"`
}

// rssItemXML matches <item> elements including optional nyaa extension tags
type rssItemXML struct {
    Title       string     `xml:"title"`
    Link        string     `xml:"link"`
    Description string     `xml:"description"`
    PubDate     string     `xml:"pubDate"`
    GUID        string     `xml:"guid"`
    Enclosure   enclosure  `xml:"enclosure"`
}

type enclosure struct {
    URL    string `xml:"url,attr"`
    Type   string `xml:"type,attr"`
    Length string `xml:"length,attr"`
}

// List returns all RSS feeds with their metadata
func (s *Store) List() ([]models.RssFeed, error) {
    entries, err := os.ReadDir(s.dir)
    if err != nil {
        return nil, fmt.Errorf("rss: failed to list: %w", err)
    }

    var feeds []models.RssFeed
    for _, entry := range entries {
        if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
            continue
        }
        feed, err := s.readMeta(entry.Name())
        if err != nil {
            continue
        }
        feeds = append(feeds, feed)
    }

    sort.Slice(feeds, func(i, j int) bool {
        return feeds[i].CreatedAt.After(feeds[j].CreatedAt)
    })

    return feeds, nil
}

// Get returns a single RSS feed by ID
func (s *Store) Get(id string) (*RssFeedFile, error) {
    path := filepath.Join(s.dir, id+".json")
    data, err := os.ReadFile(path)
    if err != nil {
        if os.IsNotExist(err) {
            return nil, fmt.Errorf("rss: not found: %s", id)
        }
        return nil, fmt.Errorf("rss: failed to read: %w", err)
    }

    var rf RssFeedFile
    if err := json.Unmarshal(data, &rf); err != nil {
        return nil, fmt.Errorf("rss: failed to parse: %w", err)
    }

    return &rf, nil
}

// Create creates a new RSS feed
func (s *Store) Create(name, url string) (*models.RssFeed, error) {
    id := generateID(name)
    now := time.Now().UTC()

    feed := models.RssFeed{
        ID:        id,
        Name:      name,
        URL:       url,
        CreatedAt: now,
    }

    rf := RssFeedFile{
        Feed:  feed,
        Items: []models.RssItem{},
    }

    if err := s.write(id, &rf); err != nil {
        return nil, err
    }

    return &rf.Feed, nil
}

// Delete removes an RSS feed
func (s *Store) Delete(id string) error {
    path := filepath.Join(s.dir, id+".json")
    if err := os.Remove(path); err != nil {
        if os.IsNotExist(err) {
            return fmt.Errorf("rss: not found: %s", id)
        }
        return fmt.Errorf("rss: failed to delete: %w", err)
    }
    return nil
}

// UpdateLastFetched updates the last fetched time for a feed
func (s *Store) UpdateLastFetched(id string) error {
    rf, err := s.Get(id)
    if err != nil {
        return err
    }

    rf.Feed.LastFetched = time.Now().UTC()
    return s.write(id, rf)
}

// FetchAndSave fetches RSS feed from URL and saves items
func (s *Store) FetchAndSave(id string) ([]models.RssItem, error) {
    rf, err := s.Get(id)
    if err != nil {
        return nil, err
    }

    resolvedURL := s.ResolveURL(rf.Feed.URL)
    log.Printf("[rss] FetchAndSave: id=%s rawURL=%s resolvedURL=%s", id, rf.Feed.URL, resolvedURL)

    items, err := fetchRSSFeed(resolvedURL)
    if err != nil {
        log.Printf("[rss] FetchAndSave: fetch failed id=%s err=%v", id, err)
        return nil, err
    }

    log.Printf("[rss] FetchAndSave: fetched %d items for id=%s", len(items), id)

    // Save items
    rf.Items = items
    rf.Feed.LastFetched = time.Now().UTC()

    if err := s.write(id, rf); err != nil {
        log.Printf("[rss] FetchAndSave: write failed id=%s err=%v", id, err)
        return nil, err
    }

    return items, nil
}

// fetchRSSFeedFromString is a test helper that parses RSS feed from a string
func fetchRSSFeedFromString(body string) ([]models.RssItem, error) {
    return parseRSSFeed(body, []byte(body))
}

// parseRSSFeed parses an RSS feed from XML struct and raw body bytes (for nyaa extension tags)
func parseRSSFeed(body string, rawBody []byte) ([]models.RssItem, error) {
    var rss rssXML
    if err := xml.Unmarshal(rawBody, &rss); err == nil && len(rss.Channel.Items) > 0 {
        // Extract nyaa:infoHash values from raw body using regex
        itemInfoHashes := extractNyaaInfoHashesFromRaw(body)

        items := make([]models.RssItem, 0, len(rss.Channel.Items))
        for i, item := range rss.Channel.Items {
            rssItem := models.RssItem{
                Title:       item.Title,
                Link:        item.Link,
                Description: item.Description,
                PubDate:     item.PubDate,
                GUID:        item.GUID,
            }
            if item.Enclosure.URL != "" {
                rssItem.Enclosure = &models.Enclosure{
                    URL:    item.Enclosure.URL,
                    Type:   item.Enclosure.Type,
                    Length: item.Enclosure.Length,
                }
            }
            infoHash := ""
            if i < len(itemInfoHashes) {
                infoHash = itemInfoHashes[i]
            }
            rssItem.Magnets = extractMagnetsFromItem(
                item.Title,
                item.Link,
                item.Description,
                item.Enclosure.URL,
                infoHash,
            )
            items = append(items, rssItem)
        }
        return items, nil
    }
    return nil, fmt.Errorf("unsupported feed format")
}

// nyaaInfoHashRe matches <nyaa:infoHash>xxx</nyaa:infoHash> in raw XML text
var nyaaInfoHashRe = regexp.MustCompile(`(?i)<nyaa:infoHash>\s*([0-9a-f]{32,})\s*</nyaa:infoHash>`)

// extractNyaaInfoHashesFromRaw extracts nyaa:infoHash values from the raw XML body in order of appearance
func extractNyaaInfoHashesFromRaw(body string) []string {
    rawBody := []byte(body)
    // First find all <item> start positions
    itemRe := regexp.MustCompile(`(?i)<item\s*[>]`)
    itemPositions := itemRe.FindAllIndex(rawBody, -1)
    if len(itemPositions) == 0 {
        return nil
    }

    // Then scan each item's text for nyaa:infoHash
    var hashes []string
    for idx, pos := range itemPositions {
        // Determine the start of this item's content
        itemStart := pos[1] // after '<item>'
        // Find the closing </item>
        var itemEnd int
        if idx+1 < len(itemPositions) {
            itemEnd = itemPositions[idx+1][0]
        } else {
            itemEnd = len(body)
        }
        itemContent := body[itemStart:itemEnd]

        // Extract nyaa:infoHash from this item
        submatch := nyaaInfoHashRe.FindStringSubmatch(itemContent)
        if submatch != nil {
            hashes = append(hashes, strings.ToLower(submatch[1]))
        }
    }
    return hashes
}

// fetchRSSFeed fetches and parses an RSS feed from a URL
func fetchRSSFeed(feedURL string) ([]models.RssItem, error) {
    log.Printf("[rss] fetchRSSFeed: requesting %s", feedURL)

    client := &http.Client{Timeout: 30 * time.Second}

    // 如果设置了 HTTP_PROXY 环境变量，使用代理
    if proxyURL := os.Getenv("HTTP_PROXY"); proxyURL != "" {
        parsed, err := url.Parse(proxyURL)
        if err != nil {
            log.Printf("[rss] fetchRSSFeed: invalid HTTP_PROXY %q: %v", proxyURL, err)
        } else {
            client.Transport = &http.Transport{Proxy: http.ProxyURL(parsed)}
            log.Printf("[rss] fetchRSSFeed: using proxy %s", parsed.String())
        }
    }

    req, err := http.NewRequest("GET", feedURL, nil)
    if err != nil {
        return nil, fmt.Errorf("rss: invalid url: %w", err)
    }
    req.Header.Set("User-Agent", "seedManage/1.0 (+https://github.com/seedManage)")
    req.Header.Set("Accept", "application/rss+xml, application/xml, application/atom+xml, text/xml, */*")

    resp, err := client.Do(req)
    if err != nil {
        return nil, fmt.Errorf("rss: failed to fetch feed: %w", err)
    }
    defer resp.Body.Close()

    log.Printf("[rss] fetchRSSFeed: status=%d content-type=%s url=%s", resp.StatusCode, resp.Header.Get("Content-Type"), feedURL)

    if resp.StatusCode != http.StatusOK {
        body, _ := io.ReadAll(resp.Body)
        log.Printf("[rss] fetchRSSFeed: non-200 body (first 500 chars): %s", truncate(string(body), 500))
        return nil, fmt.Errorf("rss: failed to fetch feed, status: %d", resp.StatusCode)
    }

    body, err := io.ReadAll(resp.Body)
    if err != nil {
        return nil, fmt.Errorf("rss: failed to read response: %w", err)
    }

    log.Printf("[rss] fetchRSSFeed: response body length=%d bytes", len(body))
    if len(body) > 0 {
        log.Printf("[rss] fetchRSSFeed: body preview (first 300 chars): %s", truncate(string(body), 300))
    }

    // Try to parse as RSS XML (handles nyaa:infoHash via raw body scan)
    bodyStr := string(body)
    if items, err := parseRSSFeed(bodyStr, body); err == nil {
        log.Printf("[rss] fetchRSSFeed: parsed as RSS, %d items", len(items))
        return items, nil
    } else {
        log.Printf("[rss] fetchRSSFeed: RSS parse attempt: %v", err)
    }

    // Try to parse as Atom XML
    var atom atomXML
    if err := xml.Unmarshal(body, &atom); err == nil && len(atom.Entries) > 0 {
        log.Printf("[rss] fetchRSSFeed: parsed as Atom, %d entries", len(atom.Entries))
        items := make([]models.RssItem, 0, len(atom.Entries))
        for _, entry := range atom.Entries {
            link := getAtomLink(entry)
            atomItem := models.RssItem{
                Title:       entry.Title,
                Link:        link,
                Description: entry.Summary,
                PubDate:     entry.Published,
                GUID:        entry.ID,
                Magnets:     extractMagnetsFromItem(entry.Title, link, entry.Summary, "", ""),
            }
            items = append(items, atomItem)
        }
        return items, nil
    } else {
        log.Printf("[rss] fetchRSSFeed: Atom parse attempt: err=%v entries=%d", err, len(atom.Entries))
    }

    return nil, fmt.Errorf("rss: unsupported feed format")
}

type atomXML struct {
    XMLName xml.Name    `xml:"feed"`
    Title   string      `xml:"title"`
    Entries []atomEntry `xml:"entry"`
}

type atomEntry struct {
    Title     string `xml:"title"`
    ID        string `xml:"id"`
    Published string `xml:"published"`
    Updated   string `xml:"updated"`
    Summary   string `xml:"summary"`
    Links     []atomLink `xml:"link"`
}

type atomLink struct {
    HRef string `xml:"href,attr"`
    Rel  string `xml:"rel,attr"`
}

func getAtomLink(entry atomEntry) string {
    for _, link := range entry.Links {
        if link.Rel == "" || link.Rel == "alternate" {
            return link.HRef
        }
    }
    if len(entry.Links) > 0 {
        return entry.Links[0].HRef
    }
    return ""
}

func (s *Store) readMeta(filename string) (models.RssFeed, error) {
    path := filepath.Join(s.dir, filename)
    data, err := os.ReadFile(path)
    if err != nil {
        return models.RssFeed{}, err
    }

    var rf RssFeedFile
    if err := json.Unmarshal(data, &rf); err != nil {
        return models.RssFeed{}, err
    }

    return rf.Feed, nil
}

func (s *Store) write(id string, rf *RssFeedFile) error {
    data, err := json.MarshalIndent(rf, "", "  ")
    if err != nil {
        return fmt.Errorf("rss: failed to marshal: %w", err)
    }

    path := filepath.Join(s.dir, id+".json")
    if err := os.WriteFile(path, data, 0644); err != nil {
        return fmt.Errorf("rss: failed to write: %w", err)
    }

    return nil
}

func generateID(name string) string {
    now := time.Now().UnixNano()
    clean := strings.Map(func(r rune) rune {
        if r == ' ' || r == '_' || r == '-' {
            return '-'
        }
        if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '-' {
            return r
        }
        return -1
    }, strings.ToLower(name))
    if clean == "" {
        clean = "rss"
    }
    return fmt.Sprintf("%s-%d", clean, now)
}

func truncate(s string, maxLen int) string {
    s = strings.ReplaceAll(s, "\n", " ")
    s = strings.Join(strings.Fields(s), " ")
    if len(s) <= maxLen {
        return s
    }
    return s[:maxLen] + "..."
}
