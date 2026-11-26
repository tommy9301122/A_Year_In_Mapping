import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../server/handler.mjs';

const origin = 'https://ayim.test';
const env = {OSU_CLIENT_ID:'123', OSU_CLIENT_SECRET:'test-secret', OSU_REDIRECT_URI:origin + '/auth/osu/callback'};
const snapshot = {
  meta:{year:2026, release:'preview', end:'2026-11-18'},
  setColumns:['beatmapset_id','mode','mapper_id','status','beatmap_count','favourite_count','playcount','title'],
  sets:[[8,'osu!',21,'Rank',2,9,10,'Cross-mode set'],[8,'osu!mania',21,'Rank',1,9,30,'Cross-mode set'],
    [9,'osu!',22,'Love',1,99,100,'Loved only'],[10,'osu!',23,'Rank',1,2,15,'Another host']],
  detailColumns:['beatmapset_id','beatmap_id','mode','gder_id','gd','playcount'],
  details:[[8,1,'osu!',21,false,6],[8,2,'osu!',22,true,4],[8,3,'osu!mania',21,false,30],
    [9,4,'osu!',22,false,100],[10,5,'osu!',23,false,15]]
};
const request = (path, options) => new Request(origin + path, options);

async function login(id) {
  const handler = createHandler(snapshot, {}, async (url, options) => {
    if (url === 'https://osu.ppy.sh/oauth/token') {
      assert.equal(options.body.get('redirect_uri'), env.OSU_REDIRECT_URI);
      assert.equal(options.body.get('code'), 'approved');
      return Response.json({access_token:'provider-token'});
    }
    assert.equal(url, 'https://osu.ppy.sh/api/v2/me');
    assert.equal(options.headers.Authorization, 'Bearer provider-token');
    return Response.json({id,username:'Current username'});
  });
  const start = await handler(request('/auth/osu/login'), env);
  const authorize = new URL(start.headers.get('Location'));
  assert.equal(authorize.origin, 'https://osu.ppy.sh');
  assert.equal(authorize.searchParams.get('scope'), 'identify');
  const state = authorize.searchParams.get('state');
  const callback = await handler(request('/auth/osu/callback?code=approved&state=' + state, {
    headers:{Cookie:start.headers.get('Set-Cookie').split(';')[0]}
  }), env);
  assert.equal(callback.headers.get('Location'), '/recap');
  const session = callback.headers.getSetCookie().find(c => c.startsWith('ayim_user='));
  assert.match(session, /HttpOnly/);
  assert.match(session, /Secure/);
  const cookie = session.split(';')[0];
  const recap = await handler(request('/api/recap?mode=osu!&userId=21', {headers:{Cookie:cookie}}), env);
  assert.match(recap.headers.get('Cache-Control'), /no-store/);
  return {handler, cookie, data:await recap.json()};
}
test('Ranked host recap matches identity, deduplicates sets and aggregates all modes', async () => {
  const {data} = await login(21);
  assert.equal(data.user.username, 'Current username');
  assert.equal(data.community.sets, 2);
  assert.equal(data.community.mappers, 2);
  assert.equal(data.personal.sets, 1);
  assert.equal(data.personal.difficulties, 3);
  assert.equal(data.personal.plays, 40);
  assert.equal(data.personal.spotlight.favourites, 9);
});
test('Loved host and Ranked guest gets community recap only, same as a non-mapper', async () => {
  for (const id of [22, 99]) assert.equal((await login(id)).data.personal, null);
});
test('invalid state, changed session, failed provider and cross-origin logout are rejected', async () => {
  const {handler, cookie} = await login(21);
  const invalid = await handler(request('/auth/osu/callback?code=approved&state=wrong'), env);
  assert.equal(invalid.headers.get('Location'), '/recap?login=failed');
  const forged = await handler(request('/api/recap', {headers:{Cookie:cookie.replace('=', '=x')}}), env);
  assert.equal((await forged.json()).user, null);
  const callback = request('/auth/osu/callback?state=sample&code=test', {headers:{Cookie:'ayim_state=sample'}});
  const failure = await createHandler(snapshot, {}, async () => new Response(null, {status:400}))(callback, env);
  assert.equal(failure.headers.get('Location'), '/recap?login=failed');
  const logout = async site => handler(request('/auth/osu/logout', {method:'POST', headers:{Origin:site, Cookie:cookie}}), env);
  assert.equal((await logout('https://other.test')).status, 403);
  assert.match((await logout(origin)).headers.get('Set-Cookie'), /Max-Age=0/);
});
test('missing OAuth configuration leaves community recap available', async () => {
  const handler = createHandler(snapshot, {});
  assert.equal((await handler(request('/auth/osu/login'))).headers.get('Location'), '/recap?login=unavailable');
  assert.equal((await (await handler(request('/api/recap'))).json()).community.sets, 2);
});
