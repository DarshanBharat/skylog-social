import type { RequestHandler } from '@sveltejs/kit';
import { measureRequestStage } from '$lib/server/requestMetrics';

export const GET: RequestHandler = async ({ url }) => {
  const appId = url.searchParams.get('appid');
  if (!appId || isNaN(Number(appId))) {
    return new Response(JSON.stringify({ error: 'invalid or missing appid' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const detailsUrl = `https://store.steampowered.com/api/appdetails?appids=${appId}`;
    const reviewsUrl = `https://store.steampowered.com/appreviews/${appId}?json=1&num_per_page=0`;

    // Fetch details and reviews in parallel
    const [detailsRes, reviewsRes] = await Promise.all([
      measureRequestStage('upstream.steam_details', () => fetch(detailsUrl)),
      measureRequestStage('upstream.steam_reviews', () => fetch(reviewsUrl))
    ]);

    let metacritic: any = null;
    let steam: any = null;

    if (detailsRes.ok) {
      const detailsData = await detailsRes.json();
      if (detailsData[appId]?.success) {
        const gameData = detailsData[appId].data;
        if (gameData.metacritic) {
          metacritic = {
            score: gameData.metacritic.score,
            url: gameData.metacritic.url
          };
        }
      }
    }

    if (reviewsRes.ok) {
      const reviewsData = await reviewsRes.json();
      if (reviewsData.success === 1 && reviewsData.query_summary) {
        const summary = reviewsData.query_summary;
        const total = summary.total_reviews;
        const positive = summary.total_positive;
        const percent = total > 0 ? Math.round((positive / total) * 100) : 0;
        
        steam = {
          percent,
          desc: summary.review_score_desc,
          count: total
        };
      }
    }

    return new Response(JSON.stringify({ metacritic, steam }), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=3600' // Cache scores for 1 hour to avoid rate-limiting
      }
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
