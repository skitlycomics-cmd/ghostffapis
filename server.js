const express = require('express');
const { FreeFireAPI } = require('./dist/index.js');

const app = express();
const PORT = process.env.PORT || 3000;
const MY_API_KEY = process.env.MY_API_KEY || 'ghost_secret_123';

// Initialize API (uses FF_OB_VERSION from Render env automatically)
const api = new FreeFireAPI();

app.get('/', (req, res) => {
  res.json({ status: 'online', service: 'ghostffapis' });
});

app.get('/like', async (req, res) => {
  const { uid, region = 'BD', key } = req.query;

  if (key !== MY_API_KEY) {
    return res.status(401).json({ status: 'error', message: 'Invalid API Key' });
  }
  if (!uid) {
    return res.status(400).json({ status: 'error', message: 'UID is required' });
  }

  try {
    // 1. Fetch profile before likes
    const profile = await api.getPlayerProfile(uid, region);
    const beforeLikes = profile?.basicInfo?.liked || 0;
    const nickname = profile?.basicInfo?.nickname || 'Unknown';

    // 2. Trigger likes (adjust method name if using custom LikeAPI in src/)
    const result = await api.sendLike(uid, region);

    // 3. Fetch profile after likes
    const updatedProfile = await api.getPlayerProfile(uid, region);
    const afterLikes = updatedProfile?.basicInfo?.liked || beforeLikes;

    return res.json({
      status: 'success',
      player: nickname,
      uid: String(uid),
      region: region.toUpperCase(),
      before_likes: beforeLikes,
      after_likes: afterLikes,
      likes_given: afterLikes - beforeLikes,
      raw: result
    });
  } catch (err) {
    return res.status(500).json({ status: 'error', message: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
