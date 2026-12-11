# Raw image masters

Full-size versions of the site's images, kept so the web copies can be regenerated. Nothing here is
built or shipped: the site uses the web-sized copies in `src/assets/`, each at most three times the
largest size it is shown at.

Metadata (camera, date, GPS location) is stripped from every file here and in `src/assets/`. Strip
it from any new photo before it is committed: `exiftool -all= <file>`.

| Master | Web copy | Shown at most |
| --- | --- | --- |
| `portrait.jpg` (800²) | `src/assets/portrait.jpg` (384²) | 128 px |
| `timeline/citylit-certificate.jpg` (1400 w) | 780 w | about 255 × 324 px |
| `timeline/gestalt-certificate.jpg` (1400 w) | 780 w | about 255 × 324 px |
| `timeline/lsc-logo.png` (403 w) | the same file | 288 px |

To remake a web copy, e.g.: `magick assets-raw/timeline/citylit-certificate.jpg -strip -resize 780x -quality 85 src/assets/timeline/citylit-certificate.jpg`
