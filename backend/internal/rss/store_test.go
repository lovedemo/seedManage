package rss

import (
    "os"
    "path/filepath"
    "testing"
)

func TestExtractMagnetsFromText(t *testing.T) {
    tests := []struct {
        name     string
        input    string
        expected int // number of magnets expected
    }{
        {
            name: "standard magnet link",
            input: `magnet:?xt=urn:btih:A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6E7F8A9B0&dn=test`,
            expected: 1,
        },
        {
            name: "nyaa nyaa-prefixed hash",
            input: `magnet:?xt=urn:btih:nyaa:A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6E7F8A9B0&dn=test`,
            expected: 1,
        },
        {
            name: "in HTML anchor tag",
            input: `<a href="magnet:?xt=urn:btih:A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6E7F8A9B0">Download</a>`,
            expected: 1,
        },
        {
            name: "multiple magnets",
            input: `magnet:?xt=urn:btih:A1B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6E7F8A9B0 text magnet:?xt=urn:btih:B2C3D4E5F6A7B8C9D0E1F2A3B4C5D6E7F8A9B0A1`,
            expected: 2,
        },
        {
            name: "too short hash - should not match",
            input: `magnet:?xt=urn:btih:ABC&dn=test`,
            expected: 0,
        },
        {
            name: "nyaa infoHash tag",
            input: `<nyaa:infoHash>32a7150c57677637396804cf5406a1084ac86dff</nyaa:infoHash>`,
            expected: 1,
        },
        {
            name: "nyaa infoHash with prefix",
            input: `some text <nyaa:infoHash>abcdef1234567890abcdef1234567890abcdef12</nyaa:infoHash> more text`,
            expected: 1,
        },
        {
            name: "nyaa infoHash mixed with magnet",
            input: `<nyaa:infoHash>a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4</nyaa:infoHash> magnet:?xt=urn:btih:1234567890abcdef1234567890abcdef12345678`,
            expected: 2,
        },
        {
            name: "nyaa infoHash too short - should not match",
            input: `<nyaa:infoHash>abc</nyaa:infoHash>`,
            expected: 0,
        },
    }

    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            result := extractMagnetsFromText(tt.input)
            if len(result) != tt.expected {
                t.Errorf("expected %d magnets, got %d: %v", tt.expected, len(result), result)
            }
        })
    }
}

func TestExtractMagnetsFromItem_NyaaInfoHash(t *testing.T) {
    infoHash := "401a270aec80586b785b734b327271409bb733e7"
    result := extractMagnetsFromItem("Test Title", "https://example.com", "desc", "", infoHash)
    if len(result) != 1 {
        t.Fatalf("expected 1 magnet, got %d: %v", len(result), result)
    }
    expected := "magnet:?xt=urn:btih:401A270AEC80586B785B734B327271409BB733E7"
    if result[0] != expected {
        t.Errorf("got %q, want %q", result[0], expected)
    }
}

func TestParseNyaaRSS(t *testing.T) {
    xmlData := `<?xml version="1.0"?>
<rss xmlns:nyaa="https://nyaa.si/xmlns/nyaa" version="2.0">
<channel>
<title>Nyaa RSS</title>
<item>
<title>Test Torrent</title>
<link>https://nyaa.si/download/123.torrent</link>
<description>Test description</description>
<pubDate>Sun, 16 Aug 2026 09:02:40 -0000</pubDate>
<nyaa:seeders>1</nyaa:seeders>
<nyaa:infoHash>401a270aec80586b785b734b327271409bb733e7</nyaa:infoHash>
<nyaa:size>1.4 GiB</nyaa:size>
</item>
</channel>
</rss>`

    items, err := fetchRSSFeedFromString(xmlData)
    if err != nil {
        t.Fatalf("failed to parse: %v", err)
    }
    if len(items) != 1 {
        t.Fatalf("expected 1 item, got %d", len(items))
    }
    if len(items[0].Magnets) != 1 {
        t.Fatalf("expected 1 magnet in item, got %d: %v", len(items[0].Magnets), items[0].Magnets)
    }
    expected := "magnet:?xt=urn:btih:401A270AEC80586B785B734B327271409BB733E7"
    if items[0].Magnets[0] != expected {
        t.Errorf("magnet = %q, want %q", items[0].Magnets[0], expected)
    }
}

func TestParseNyaaRSSMultiItem(t *testing.T) {
    xmlData := `<?xml version="1.0"?>
<rss xmlns:nyaa="https://nyaa.si/xmlns/nyaa" version="2.0">
<channel>
<title>Nyaa RSS</title>
<item>
<title>Item One</title>
<link>https://nyaa.si/download/1.torrent</link>
<description>desc1</description>
<nyaa:infoHash>401a270aec80586b785b734b327271409bb733e7</nyaa:infoHash>
</item>
<item>
<title>Item Two</title>
<link>https://nyaa.si/download/2.torrent</link>
<description>desc2</description>
<nyaa:infoHash>0237425fe30375f90bdf9e37fc8797a610bbe7e6</nyaa:infoHash>
</item>
<item>
<title>Item Three No Hash</title>
<link>https://nyaa.si/download/3.torrent</link>
<description>desc3</description>
</item>
</channel>
</rss>`

    items, err := fetchRSSFeedFromString(xmlData)
    if err != nil {
        t.Fatalf("failed to parse: %v", err)
    }
    if len(items) != 3 {
        t.Fatalf("expected 3 items, got %d", len(items))
    }
    // Item 1
    if len(items[0].Magnets) != 1 {
        t.Errorf("item 0: expected 1 magnet, got %d: %v", len(items[0].Magnets), items[0].Magnets)
    } else if items[0].Magnets[0] != "magnet:?xt=urn:btih:401A270AEC80586B785B734B327271409BB733E7" {
        t.Errorf("item 0: got %q", items[0].Magnets[0])
    }
    // Item 2
    if len(items[1].Magnets) != 1 {
        t.Errorf("item 1: expected 1 magnet, got %d: %v", len(items[1].Magnets), items[1].Magnets)
    } else if items[1].Magnets[0] != "magnet:?xt=urn:btih:0237425FE30375F90BDF9E37FC8797A610BBE7E6" {
        t.Errorf("item 1: got %q", items[1].Magnets[0])
    }
    // Item 3 — no nyaa:infoHash, should have 0 magnets
    if len(items[2].Magnets) != 0 {
        t.Errorf("item 2: expected 0 magnets, got %d: %v", len(items[2].Magnets), items[2].Magnets)
    }
}

func TestParseRealNyaaRSSFile(t *testing.T) {
    // Try to find data/rss/test.xml relative to the backend module
    candidates := []string{
        filepath.Join("..", "..", "data", "rss", "test.xml"),
        `D:\github\seedManage\data\rss\test.xml`,
    }
    var path string
    var found bool
    for _, c := range candidates {
        if _, err := os.Stat(c); err == nil {
            path = c
            found = true
            break
        }
    }
    if !found {
        t.Skip("data/rss/test.xml not found, skipping real-file test")
    }

    data, err := os.ReadFile(path)
    if err != nil {
        t.Fatalf("failed to read %s: %v", path, err)
    }

    items, err := fetchRSSFeedFromString(string(data))
    if err != nil {
        t.Fatalf("failed to parse real nyaa RSS: %v", err)
    }
    if len(items) == 0 {
        t.Fatal("expected items, got 0")
    }

    // Count items that have magnets
    withMagnets := 0
    for i, item := range items {
        if len(item.Magnets) > 0 {
            withMagnets++
            // Verify the magnet looks correct
            m := item.Magnets[0]
            if len(m) < len("magnet:?xt=urn:btih:")+32 {
                t.Errorf("item %d: magnet too short: %q", i, m)
            }
        }
    }

    // The real test.xml should have many items, all with nyaa:infoHash
    if withMagnets == 0 {
        t.Error("expected at least some items with magnets, got 0")
    }
    t.Logf("parsed %d items, %d with magnets", len(items), withMagnets)
}
