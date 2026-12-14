const express = require('express');
const ff = require('./dist/index.js');

const app = express();
const PORT = process.env.PORT || 3000;
const MY_API_KEY = process.env.MY_API_KEY || 'ghost_secret_123';

// Initialize both API classes exported by src/index.ts
const api = new ff.FreeFireAPI();
const likeApi = ff.LikeAPI ? new ff.LikeAPI() : api;

// 1. Health check & method inspector (helps verify everything is loaded)
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    service: 'ghostffapis',
    obVersion: process.env.FF_OB_VERSION || 'default',
    apiMethods: Object.getOwnPropertyNames(Object.getPrototypeOf(api)),
    likeMethods: Object.getOwnPropertyNames(Object.getPrototypeOf(likeApi))
  });
});

// 2. Guest account generator endpoint (creates fresh accounts in config/credentials/{region}.yaml)
app.get('/register', async (req, res) => {
  const { region = 'BD', count = 5, key } = req.query;
  if (key !== MY_API_KEY) return res.status(401).json({ error: 'Invalid API Key' });

  const created = [];
  const errors = [];
  const total = Math.min(Number(count) || 1, 20); // Max 20 per request to avoid timeouts

  for (let i = 0; i < total; i++) {
    try {
      const regFn = api.registerAccount || api.register || api.createGuest;
      if (!regFn) throw new Error('Register method not found on FreeFireAPI');
      const acc = await regFn.call(api, region.toUpperCase());
      created.push(acc);
    } catch (err) {
      errors.push(err.message);
    }
  }

  res.json({ status: 'done', region: region.toUpperCase(), createdCount: created.length, created, errors });
});

// 3. Main Like endpoint
app.get('/like', async (req, res) => {
  const { uid, region = 'BD', key } = req.query;

  if (key !== MY_API_KEY) {
    return res.status(401).json({ status: 'error', message: 'Invalid API Key' });
  }
  if (!uid) {
    return res.status(400).json({ status: 'error', message: 'UID is required' });
  }

  const targetRegion = region.toUpperCase();

  try {
    // Dynamically find profile & like methods from the compiled library
    const profileFn = api.getPlayerProfile || api.getProfile || api.getAccountInfo;
    const likeFn = likeApi.sendLike || likeApi.like || likeApi.sendLikes || api.sendLike;

    let beforeLikes = 0;
    let nickname = 'Unknown';

    if (profileFn) {
      const beforeData = await profileFn.call(api, uid, targetRegion);
      beforeLikes = beforeData?.basicInfo?.liked ?? beforeData?.liked ?? 0;
      nickname = beforeData?.basicInfo?.nickname ?? beforeData?.nickname ?? 'Unknown';
    }

    if (!likeFn) {
      return res.status(500).json({
        status: 'error',
        message: 'Like method not found',
        availableMethods: Object.getOwnPropertyNames(Object.getPrototypeOf(likeApi))
      });
    }

    // Send the like request
    const likeResult = await likeFn.call(likeApi, uid, targetRegion);

    let afterLikes = beforeLikes;
    if (profileFn) {
      const afterData = await profileFn.call(api, uid, targetRegion);
      afterLikes = afterData?.basicInfo?.liked ?? afterData?.liked ?? beforeLikes;
    }

    return res.json({
      status: 'success',
      player: nickname,
      uid: String(uid),
      region: targetRegion,
      before_likes: beforeLikes,
      after_likes: afterLikes,
      likes_given: Math.max(0, afterLikes - beforeLikes),
      details: likeResult
    });
  } catch (err) {
    return res.status(500).json({ status: 'error', message: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`ghostffapis running on port ${PORT}`);
});
      
