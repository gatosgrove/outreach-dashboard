# Google Maps Scraper

A simple Node.js scraper using Puppeteer to extract business information from Google Maps.

## Features

- ✅ Search any query on Google Maps
- ✅ Extract: business name, address, phone, website, rating
- ✅ Export results to CSV
- ✅ Anti-bot detection measures:
  - Random delays between actions
  - Common user-agent string
  - Scrolling to load more results
  - WebDriver detection bypass

## Installation

```bash
cd maps-scraper
npm install
```

## Usage

```bash
node scraper.js "your search query"
```

### Examples

```bash
node scraper.js "dentist Sunnyvale"
node scraper.js "coffee shops San Francisco"
node scraper.js "plumbers near Austin TX"
```

## Output

Results are saved to `results.csv` with the following columns:
- Name
- Address
- Phone
- Website
- Rating

## Configuration

You can modify these settings at the top of `scraper.js`:

| Setting | Default | Description |
|---------|---------|-------------|
| `MAX_RESULTS` | 20 | Maximum number of businesses to scrape |
| `OUTPUT_FILE` | results.csv | Output file name |
| `headless` | false | Set to `true` to run without browser window |

## Notes

⚠️ **Important**: Web scraping may violate Google's Terms of Service. Use responsibly and for educational purposes only.

- The script runs with a visible browser by default so you can watch it work
- Change `headless: false` to `headless: true` in the code for silent operation
- Google Maps may occasionally require CAPTCHA verification
- Results depend on your location and Google's response






