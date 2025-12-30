const express = require("express");
const cors = require("cors");
const { YtDlp } = require("ytdlp-nodejs");

const app = express();
const ytdlp = new YtDlp();
app.use(cors());
app.use(express.json());

// Error handler for malformed JSON
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: "Invalid JSON in request body" });
  }
  next();
});

function filterMainFormats(formats) {
  return formats
    .filter(f => f.url && f.ext === "mp4")
    .map(f => ({
      format_id: f.format_id,
      quality: f.format_note || `${f.height || f.width}p`,
      size: f.filesize ? (f.filesize / 1024 / 1024).toFixed(1) + " MB" : "Unknown",
      url: f.url,
      ext: f.ext
    }))
    .sort((a, b) => {
      const aSize = parseFloat(a.size);
      const bSize = parseFloat(b.size);
      if (isNaN(aSize)) return 1;
      if (isNaN(bSize)) return -1;
      return bSize - aSize;
    })
    .slice(0, 4);
}

app.post("/api/parse", async (req, res) => {
  const { link } = req.body;
  
  if (!link) {
    return res.status(400).json({ error: "No link provided" });
  }

  console.log("🔗 Processing:", link);

  try {
    // Get video info
    const info = await ytdlp.getInfoAsync(link);
    console.log("✅ Video title:", info.title);

    const formats = filterMainFormats(info.formats);

    if (!formats.length) {
      console.log("⚠️ No suitable formats found, trying fallback...");
      
      // Fallback: return best available format
      const fallbackFormats = info.formats
        .filter(f => f.url && f.ext === "mp4")
        .slice(0, 3)
        .map(f => ({
          format_id: f.format_id,
          quality: f.format_note || `${f.height || f.width}p`,
          size: f.filesize ? (f.filesize / 1024 / 1024).toFixed(1) + " MB" : "Unknown",
          url: f.url,
          ext: f.ext
        }));

      if (fallbackFormats.length === 0) {
        return res.status(400).json({
          error: "No downloadable formats found"
        });
      }

      return res.json({
        title: info.title,
        thumbnail: info.thumbnail,
        formats: fallbackFormats
      });
    }

    res.json({
      title: info.title,
      thumbnail: info.thumbnail,
      formats
    });
  } catch (error) {
    console.error("❌ Error:", error.message);
    res.status(500).json({ 
      error: "Failed to process video",
      details: error.message 
    });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () =>
  console.log(`🚀 Backend running on port ${PORT}`)
);