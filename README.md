# Eric Wallengren Photography

Local Docker-first live event photography portfolio for:

- Showing selected concert, festival, street, landscape, sky, venue, and artist photography work
- Uploading one or more photos with titles, categories, captions, and featured status
- Featuring miscellaneous work separately when photos are categorized as `Miscellaneous`
- Preparing captions for Facebook, Instagram, and Threads
- Capturing venue, promoter, artist, editorial, and event inquiries
- Testing notification email locally with Mailpit

Public contact details used by the site:

- Eric Wallengren
- Edinburgh, Scotland
- fzbassman@yahoo.com
- +44 7956 086098

## Run Locally

```bash
docker compose up --build
```

Open:

- Website: http://localhost:3000
- Mailpit inbox: http://localhost:8025

The local upload admin token is:

```text
local-dev-token
```

## Local Data

Uploaded photos are stored in:

```text
data/uploads
```

Photo metadata and inquiry records are stored in:

```text
data/db.json
```

These are mounted into the Docker container so local test data survives container restarts.

## Email Testing

The inquiry form sends notification email to Mailpit through SMTP. Submit a test inquiry on the site, then open http://localhost:8025 to inspect the captured email.

## Production Notes

This is intentionally local-first. Before hosting, the likely production upgrades are:

- Replace local image storage with S3, Cloudflare R2, or managed media storage
- Move the admin upload surface behind authentication
- Use a real email provider such as Postmark, Resend, or SendGrid
- Add Open Graph image metadata for richer Facebook and Threads sharing
- Add analytics and spam protection for inquiry forms
