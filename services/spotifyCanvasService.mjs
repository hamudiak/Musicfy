import axios from 'axios';
import { getToken } from './spotifyAuthService.mjs';

export async function getCanvases(trackUriOrId) {
  if (!trackUriOrId) return null;
  const uri = trackUriOrId.startsWith('spotify:track:')
    ? trackUriOrId
    : `spotify:track:${trackUriOrId.replace(/^spotify_/, '')}`;

  try {
    const accessToken = await getToken('transport', 'mobile-web-player');
    if (!accessToken) {
      return null;
    }

    const { CanvasRequest, CanvasResponse } = (await import('../proto/_canvas_pb.cjs')).default;
    const canvasRequest = new CanvasRequest();
    const track = new CanvasRequest.Track();
    track.setTrackUri(uri);
    canvasRequest.addTracks(track);

    const requestBytes = canvasRequest.serializeBinary();

    const response = await axios.post(
      'https://spclient.wg.spotify.com/canvaz-cache/v0/canvases',
      requestBytes,
      {
        responseType: 'arraybuffer',
        timeout: 5000,
        headers: {
          'Accept': 'application/protobuf',
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept-Language': 'en',
          'User-Agent': 'Spotify/9.0.34.593 iOS/18.4 (iPhone15,3)',
          'Accept-Encoding': 'gzip, deflate, br',
          'Authorization': `Bearer ${accessToken}`,
        },
      }
    );

    if (response.status !== 200) {
      return null;
    }

    const parsed = CanvasResponse.deserializeBinary(response.data).toObject();
    const firstCanvas = parsed?.canvasesList?.[0];
    if (firstCanvas && firstCanvas.url && firstCanvas.url.startsWith('https://canvaz.scdn.co/')) {
      return {
        success: true,
        canvasUrl: firstCanvas.url,
        trackUri: firstCanvas.trackUri,
        artistName: firstCanvas.artistName,
        artistAvatarUrl: firstCanvas.artistAvatarUrl,
      };
    }
    return null;
  } catch (error) {
    return null;
  }
}
