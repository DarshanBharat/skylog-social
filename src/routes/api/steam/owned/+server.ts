import type { RequestHandler } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';

export const GET: RequestHandler = async ({ url }) => {
  const query = url.searchParams.get('q') || url.searchParams.get('steamId');
  
  if (!query) {
    return new Response(JSON.stringify({ error: 'missing search query or steam ID' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const cleanQuery = query.trim();
  let steamId = '';

  // 1. Resolve custom vanity URL or verify SteamID64
  if (/^\d{17}$/.test(cleanQuery)) {
    steamId = cleanQuery;
  } else {
    if (!/^[a-zA-Z0-9_-]+$/.test(cleanQuery)) {
      return new Response(JSON.stringify({ error: 'Invalid Steam vanity URL / username format. Only alphanumeric characters, underscores, and dashes are allowed.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    // It's a custom vanity username. Fetch the main profile page to extract their SteamID64.
    const profileUrl = `https://steamcommunity.com/id/${cleanQuery}/`;
    try {
      const profileRes = await fetch(profileUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });
      if (!profileRes.ok) {
        return new Response(JSON.stringify({ error: `Failed to load Steam profile page: ${profileRes.statusText}` }), {
          status: profileRes.status,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      const htmlText = await profileRes.text();
      const steamidMatch = htmlText.match(/"steamid"\s*:\s*"(\d+)"/) || htmlText.match(/g_rgProfileData\s*=\s*\{[^}]*"steamid"\s*:\s*"(\d+)"/);
      if (steamidMatch) {
        steamId = steamidMatch[1];
      } else {
        return new Response(JSON.stringify({ error: 'Could not resolve Steam ID from username. Please make sure the profile exists and is public.' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    } catch (err: any) {
      return new Response(JSON.stringify({ error: `Vanity URL resolution failed: ${err.message || String(err)}` }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }

  // 2. Fetch owned games
  const apiKey = env.STEAM_API_KEY || process.env.STEAM_API_KEY || '';

  if (apiKey) {
    // Fetch using official Steam Web API
    const steamApiUrl = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${apiKey}&steamid=${steamId}&format=json&include_appinfo=true`;
    try {
      const apiRes = await fetch(steamApiUrl);
      if (apiRes.ok) {
        const data = await apiRes.json();
        const rawGames = data.response?.games || [];
        if (rawGames.length > 0) {
          const games = rawGames.map((g: any) => ({
            appId: String(g.appid),
            name: g.name,
            hoursOnRecord: (g.playtime_forever || 0) / 60
          }));
          return new Response(JSON.stringify({ games }), {
            headers: { 'Content-Type': 'application/json' }
          });
        }
      } else if (apiRes.status === 401) {
        return new Response(JSON.stringify({ error: 'Steam Web API error: Unauthorized. The configured STEAM_API_KEY is invalid.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    } catch (err) {}
  } else {
    return new Response(JSON.stringify({ error: 'No Steam Web API Key configured on the server. Please add STEAM_API_KEY to your .env file.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Fallback to HTML scraper or legacy XML endpoint
  const xmlUrl = `https://steamcommunity.com/profiles/${steamId}/games/?xml=1`;
  try {
    const res = await fetch(xmlUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });
    
    let xmlText = '';
    if (res.ok) {
      xmlText = await res.text();
    }
    
    const games: any[] = [];
    if (xmlText && !xmlText.includes('<error>')) {
      const gameBlockRegex = /<game>(.*?)<\/game>/gs;
      let match;
      while ((match = gameBlockRegex.exec(xmlText)) !== null) {
        const gameContent = match[1];
        const appIdMatch = gameContent.match(/<appID>(\d+)<\/appID>/);
        const nameMatch = gameContent.match(/<name><\!\[CDATA\[(.*?)\]\]><\/name>/) || gameContent.match(/<name>(.*?)<\/name>/);
        const hoursOnRecordMatch = gameContent.match(/<hoursOnRecord>([\d\.,]+)<\/hoursOnRecord>/);
        
        if (appIdMatch && nameMatch) {
          const appId = appIdMatch[1];
          const name = nameMatch[1];
          const hoursOnRecord = hoursOnRecordMatch ? parseFloat(hoursOnRecordMatch[1].replace(/,/g, '')) : 0;
          games.push({ appId, name, hoursOnRecord });
        }
      }
    }

    if (games.length === 0) {
      // Scrape profile games HTML page and parse the embedded rgGames JSON payload
      const htmlGamesUrl = `https://steamcommunity.com/profiles/${steamId}/games/?tab=all`;
      const htmlRes = await fetch(htmlGamesUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });
      if (htmlRes.ok) {
        const htmlText = await htmlRes.text();
        // Extract the rgGames variable value
        const rgGamesMatch = htmlText.match(/var\s+rgGames\s*=\s*(\[.*?\]);/s) || htmlText.match(/rgGames\s*=\s*(\[.*?\]);/s);
        if (rgGamesMatch) {
          try {
            const rawParsed = JSON.parse(rgGamesMatch[1]);
            const mapped = rawParsed.map((rg: any) => ({
              appId: String(rg.appid),
              name: rg.name,
              hoursOnRecord: rg.hours_forever ? parseFloat(String(rg.hours_forever).replace(/,/g, '')) : 0
            }));
            if (mapped.length > 0) {
              return new Response(JSON.stringify({ games: mapped }), {
                headers: { 'Content-Type': 'application/json' }
              });
            }
          } catch (jsonErr) {}
        }
      }

      return new Response(JSON.stringify({ error: 'No games returned. Steam now restricts anonymous XML/HTML profile page queries, requiring a Steam Web API Key for this application to fetch your games. Please ensure the host has configured the STEAM_API_KEY environment variable in their .env file, and that your Steam profile Game Details privacy setting is set to Public.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({ games }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
