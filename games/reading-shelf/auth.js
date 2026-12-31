// 회원가입, 로그인, 비밀번호 찾기, 회원 탈퇴
/* ---------- 화면 ---------- */
const MODES = {
  login:   { title: '로그인', submit: '로그인', fields: ['email', 'password'], links: ['signup', 'forgot'] },
  signup:  { title: '회원가입', submit: '가입하기', fields: ['name', 'reader', 'email', 'password', 'agree'], links: ['login'] },
  forgot:  { title: '비밀번호 찾기', submit: '메일 받기', fields: ['email'], links: ['login'] },
  newpass: { title: '새 비밀번호 정하기', submit: '비밀번호 바꾸기', fields: ['password'], links: [] },
};
const LINKS = { login: '로그인으로 돌아가기', signup: '처음이에요, 회원가입', forgot: '비밀번호를 잊었어요' };
let mode = 'login';

function setMode(next, info = '') {
  mode = next;
  const m = MODES[mode];
  $('authTitle').textContent = m.title;
  $('authSubmit').textContent = m.submit;
  for (const f of ['name', 'reader', 'email', 'password', 'agree']) $(f + 'Field').hidden = !m.fields.includes(f);
  const fresh = mode === 'signup' || mode === 'newpass';
  $('password').autocomplete = fresh ? 'new-password' : 'current-password';
  $('password').value = '';
  $('passwordHint').hidden = !fresh;
  $('agree').checked = false;
  $('authErr').textContent = '';
  $('authInfo').textContent = info;
  $('authLinks').replaceChildren(...m.links.map(to => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'plain', textContent: LINKS[to] });
    b.onclick = () => setMode(to);
    return b;
  }));
}

const cleanName = text => text.trim().replace(/\s+/g, ' ');
const chosen = group => document.querySelector(`input[name=${group}]:checked`)?.value;
function markReader(who) { for (const el of document.querySelectorAll('input[name=myReader]')) el.checked = el.value === who; }
async function saveReader(who) {      // 의자에 앉을 사람을 계정에 저장
  markReader(who);
  if (!store.cloud) return localStorage.setItem('reading-person', who);
  try {
    const { error } = await (await store.connect()).auth.updateUser({ data: { reader: who } });
    if (error) throw error;
    if (member) member.reader = who;
    return true;
  } catch { $('accountErr').textContent = '사람을 저장하지 못했어요. 다시 골라 주세요.'; }
}
function showName(name) {     // 이름이 없으면 '나의 책장'
  $('shelfName').textContent = document.title = name ? `${name}의 책장` : '나의 책장';
}

function showAuth(next, info) {
  closeShelf();
  showName('');
  setMode(next, info);
  $('auth').hidden = false;
  $('account').hidden = true;
}

/* ---------- 오류 안내 ---------- */
const PROBLEMS = {
  invalid_credentials: '이메일이나 비밀번호가 맞지 않아요.',
  email_not_confirmed: '아직 메일 확인을 하지 않았어요. 받은 메일의 링크를 눌러 주세요.',
  user_already_exists: '이미 가입한 이메일이에요. 로그인해 주세요.',
  email_exists: '이미 가입한 이메일이에요. 로그인해 주세요.',
  email_address_invalid: '사용할 수 없는 이메일이에요. 주소를 확인해 주세요.',
  email_address_not_authorized: '지금은 이 주소로 메일을 보낼 수 없어요. 사이트 운영자에게 알려 주세요.',
  over_email_send_rate_limit: '메일을 너무 많이 보냈어요. 한 시간쯤 뒤에 다시 해 주세요.',
  over_request_rate_limit: '너무 여러 번 시도했어요. 몇 분 뒤에 다시 해 주세요.',
  weak_password: '더 어려운 비밀번호를 정해 주세요.',
  same_password: '지금 쓰는 비밀번호와 다른 것으로 정해 주세요.',
  signup_disabled: '지금은 새로 가입할 수 없어요.',
  otp_expired: '링크가 만료됐거나 이미 쓴 링크예요. 다시 시도해 주세요.',
};
const explain = e => PROBLEMS[e?.code] ?? '연결하지 못했어요. 인터넷을 확인하고 다시 해 주세요.';

/* ---------- 로그인 상태 ---------- */
let member = null;            // 로그인한 사람 { id, email }
let recovering = false;       // 비밀번호 찾기 링크로 들어온 상태

function apply(event, session, info) {
  if (event === 'PASSWORD_RECOVERY') recovering = true;
  if (!session) {
    const wasIn = member;
    member = null;
    recovering = false;
    if (wasIn || $('auth').hidden) showAuth('login', info);
    return;
  }
  if (recovering) {
    if (mode !== 'newpass' || $('auth').hidden) { member = null; showAuth('newpass'); }
    return;
  }
  if (member?.id === session.user.id) return;
  member = { id: session.user.id, email: session.user.email, name: cleanName(String(session.user.user_metadata?.name ?? '')).slice(0, 20) };
  const who = session.user.user_metadata?.reader;
  member.reader = who === 'man' || who === 'woman' ? who : null;
  showName(member.name);
  store.setUser(member.id);
  $('auth').hidden = true;
  $('account').hidden = false;
  $('accountEmail').textContent = member.email;
  markReader(member.reader);
  Scene.enter({ id: member.id, reader: member.reader }, saveReader);
  openShelf();
}

$('authForm').addEventListener('submit', async e => {
  e.preventDefault();
  if ($('authSubmit').disabled) return;
  const now = mode, uses = f => MODES[now].fields.includes(f);
  const name = cleanName($('name').value), email = $('email').value.trim(), password = $('password').value;
  const wrong = uses('name') && !name ? ['name', '이름을 적어 주세요.']
    : uses('reader') && !chosen('newReader') ? ['newReader', '책 읽는 사람을 골라 주세요.']
    : uses('email') && !/^\S+@\S+\.\S+$/.test(email) ? ['email', '이메일을 바르게 적어 주세요.']
    : uses('password') && !password ? ['password', '비밀번호를 적어 주세요.']
    : now !== 'login' && uses('password') && password.length < 8 ? ['password', '비밀번호는 8자 이상으로 정해 주세요.']
    : uses('agree') && !$('agree').checked ? ['agree', '안내를 읽고 동의에 표시해 주세요.'] : null;
  $('authErr').textContent = wrong ? wrong[1] : '';
  $('authInfo').textContent = '';
  if (wrong) return ($(wrong[0]) ?? document.querySelector(`input[name=${wrong[0]}]`)).focus();

  $('authSubmit').disabled = true;
  try {
    const { auth } = await store.connect();
    // 메일 속 링크가 돌아올 주소. 파일로 열었을 때는 Supabase에 정해 둔 주소를 쓴다
    const back = location.protocol.startsWith('http') ? location.origin + location.pathname : undefined;
    if (now === 'login') {
      const { error } = await auth.signInWithPassword({ email, password });
      if (error) throw error;
    } else if (now === 'signup') {
      const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: back, data: { name, reader: chosen('newReader') } } });
      if (error) throw error;
      if (!data.session) {
        if (data.user?.identities?.length === 0) throw { code: 'user_already_exists' };
        setMode('login', `${email}로 확인 메일을 보냈어요. 메일의 링크를 누르면 가입이 끝나요.`);
      }
    } else if (now === 'forgot') {
      const { error } = await auth.resetPasswordForEmail(email, { redirectTo: back });
      if (error) throw error;
      setMode('login', '가입한 이메일이라면 비밀번호를 바꾸는 링크를 보냈어요. 메일을 확인해 주세요.');
    } else {
      const { error } = await auth.updateUser({ password });
      if (error) throw error;
      recovering = false;
      const { data } = await auth.getSession();
      apply('SIGNED_IN', data.session);
    }
    $('password').value = '';
  } catch (err) {
    $('authErr').textContent = explain(err);
  } finally {
    $('authSubmit').disabled = false;
  }
});

/* ---------- 내 계정 ---------- */
$('account').onclick = () => {
  $('accountErr').textContent = '';
  $('newName').value = member.name;
  $('accountBox').showModal();
};
for (const el of document.querySelectorAll('input[name=myReader]')) el.onchange = () => { $('accountErr').textContent = ''; Scene.setReader(el.value, true); };
$('nameForm').addEventListener('submit', async e => {
  e.preventDefault();
  if ($('nameSave').disabled) return;
  const name = cleanName($('newName').value);
  $('accountErr').textContent = name ? '' : '이름을 적어 주세요.';
  if (!name) return $('newName').focus();
  $('nameSave').disabled = true;
  try {
    const { error } = await (await store.connect()).auth.updateUser({ data: { name } });
    if (error) throw error;
    if (member) showName(member.name = name);
    $('accountBox').close();
  } catch {
    $('accountErr').textContent = '이름을 바꾸지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.';
  } finally {
    $('nameSave').disabled = false;
  }
});

$('accountClose').onclick = () => $('accountBox').close();
$('logout').onclick = async () => {
  const { auth } = await store.connect();
  await auth.signOut({ scope: 'local' });
  $('accountBox').close();
};
$('leave').onclick = async () => {
  if (!await ask('정말 탈퇴할까요?\n계정과 책 기록, 독서 시간이 모두 지워지고 되돌릴 수 없어요.', '탈퇴', '그만두기')) return;
  $('leave').disabled = true;
  $('accountErr').textContent = '';
  try {
    await store.deleteAccount();
    Timer.wipe();
    await (await store.connect()).auth.signOut({ scope: 'local' });
    $('accountBox').close();
    apply('SIGNED_OUT', null, '탈퇴했어요. 기록을 모두 지웠어요.');
  } catch {
    $('accountErr').textContent = '탈퇴를 끝내지 못했어요. 잠시 뒤 다시 눌러 주세요.';
  } finally {
    $('leave').disabled = false;
  }
};

/* ---------- 시작 ---------- */
(async () => {
  if (!store.cloud) {
    Scene.enter({ id: 'local', reader: localStorage.getItem('reading-person') }, saveReader);
    return openShelf();
  }
  // 관리자용 키가 들어 있으면 누구나 모든 기록을 볼 수 있으므로 멈춘다
  if (/^sb_secret_/.test(SUPABASE.key.trim()) || jwtRole(SUPABASE.key.trim()) === 'service_role') {
    return notify('config.js에 비밀 키가 들어 있어요. 지우고 sb_publishable_ 로 시작하는 키를 넣어 주세요. 이미 인터넷에 올렸다면 Supabase에서 비밀 키를 새로 바꿔야 해요.');
  }
  notify('책장을 여는 중이에요.');
  const hash = new URLSearchParams(location.hash.slice(1));
  recovering = hash.get('type') === 'recovery';
  try {
    const { auth } = await store.connect();
    const { data } = await auth.getSession();
    notify('');
    apply('INITIAL_SESSION', data.session);
    if (hash.has('error')) {
      history.replaceState(null, '', location.pathname);
      if (!data.session) $('authErr').textContent = explain({ code: hash.get('error_code') ?? 'otp_expired' });
    }
    // 콜백 안에서 바로 다른 요청을 하면 멈출 수 있어 잠깐 뒤에 처리한다
    auth.onAuthStateChange((event, session) => {
      if (event !== 'INITIAL_SESSION') setTimeout(() => apply(event, session));
    });
  } catch {
    notify('Supabase에 연결하지 못했어요. 인터넷과 config.js의 주소를 확인하고 새로고침해 주세요.');
  }
})();
function jwtRole(key) {
  try { return JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; } catch { return null; }
}
