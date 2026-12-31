// 독서 목표: 하루에 읽을 시간, 한 달과 한 해에 다 읽을 책 수. 고른 것 하나만 보여 준다
const Goals = (() => {
  const MIN = 60000;
  const KINDS = {
    day: { label: '하루에 몇 분 읽을까요?', unit: '분', most: 1440, none: '하루에 읽을 시간을 정해 보세요.' },
    month: { label: '한 달에 몇 권 읽을까요?', unit: '권', most: 999, none: '한 달에 읽을 책 수를 정해 보세요.' },
    year: { label: '한 해에 몇 권 읽을까요?', unit: '권', most: 9999, none: '한 해에 읽을 책 수를 정해 보세요.' },
  };
  let goals = {}, ready = false, kind = 'day', visit = 0, busy = false, timer = 0;

  // 하루 목표를 며칠째 이어서 채웠는지. 오늘 아직 못 채웠어도 어제까지의 기록은 이어진다
  function streak(days, aim) {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    const met = () => (days.get(+d) ?? 0) >= aim, back = () => d.setDate(d.getDate() - 1);
    let n = 0;
    if (!met()) back();
    while (met()) { n++; back(); }
    return n;
  }

  function draw(edit = false) {
    const aim = goals[kind], k = KINDS[kind], form = ready && (edit || !aim);
    for (const b of $('goalTabs').children) b.setAttribute('aria-pressed', b.dataset.goal === kind);
    $('goalView').hidden = !ready || form;
    $('goalForm').hidden = !form;
    $('goalNone').textContent = !ready ? '목표를 불러오지 못했어요. 새로고침해 주세요.' : aim ? '' : k.none;
    if (form) {
      $('goalLabel').textContent = k.label;
      $('goalUnit').textContent = k.unit;
      $('goalValue').value = aim ?? '';
      $('goalErr').textContent = '';
      $('goalDrop').hidden = $('goalBack').hidden = !aim;
      return;
    }
    if (!ready) return;
    const now = new Date(), today = dayText(now);
    let have, full, left = '', list = [], days = 0;
    if (kind === 'day') {
      const sum = Timer.days(), ms = sum.get(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) ?? 0, need = aim * MIN;
      have = ms / need; full = ms >= need; days = streak(sum, need);
      $('goalWhen').textContent = '오늘';
      $('goalNow').textContent = Timer.words(ms);
      $('goalAim').textContent = `목표 ${Timer.words(need)}`;
      left = full ? '오늘 목표를 채웠어요!' : `${Timer.words(Math.ceil((need - ms) / MIN) * MIN)} 더 읽으면 돼요.`;
    } else {
      const span = today.slice(0, kind === 'month' ? 7 : 4);
      list = books.filter(b => !b.reading && b.finished?.startsWith(span)).sort((a, b) => a.finished < b.finished ? 1 : -1);
      have = list.length / aim; full = list.length >= aim;
      $('goalWhen').textContent = kind === 'month' ? `${now.getMonth() + 1}월` : `${now.getFullYear()}년`;
      $('goalNow').textContent = `${list.length}권`;
      $('goalAim').textContent = `목표 ${aim}권`;
      left = full ? `${kind === 'month' ? '이번 달' : '올해'} 목표를 채웠어요!` : `${aim - list.length}권 더 읽으면 돼요.`;
    }
    $('ring').style.setProperty('--part', Math.min(1, have) * 100 + '%');
    $('ring').classList.toggle('full', full);
    $('goalLeft').textContent = left;
    $('goalStreak').textContent = days > 1 ? `${days}일째 이어서 채우고 있어요.` : '';
    $('goalBooks').replaceChildren(...list.map(b => Object.assign(document.createElement('li'), { textContent: b.title })));
  }

  async function save(value) {
    const mine = visit, what = kind;
    busy = $('goalSave').disabled = $('goalDrop').disabled = true;
    try {
      await store.setGoal(what, value);
      if (mine !== visit) return;
      goals = { ...goals, [what]: value };
      if (what === kind) draw();
    } catch { if (mine === visit && what === kind) $('goalErr').textContent = '저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'; }
    finally { busy = $('goalSave').disabled = $('goalDrop').disabled = false; }
  }
  $('goalForm').addEventListener('submit', e => {
    e.preventDefault();
    if (busy) return;
    const text = $('goalValue').value.trim(), { most, unit } = KINDS[kind];
    if (!/^\d+$/.test(text) || +text < 1 || +text > most) {
      $('goalErr').textContent = `1부터 ${most}까지 숫자로 적어 주세요.${unit === '분' ? ' 1시간은 60분이에요.' : ''}`;
      return $('goalValue').focus();
    }
    save(+text);
  });
  $('goalDrop').onclick = () => { if (!busy) save(null); };
  $('goalBack').onclick = () => draw();
  $('goalEdit').onclick = () => { draw(true); $('goalValue').focus(); };
  $('goalTabs').onclick = e => { const b = e.target.closest('button'); if (b) { kind = b.dataset.goal; draw(); } };
  $('goalOpen').onclick = () => {
    draw();
    $('goalBox').showModal();
    timer = setInterval(() => { if (!$('goalView').hidden) draw(); }, 10000);      // 재는 동안에도 맞게
  };
  $('goalClose').onclick = () => $('goalBox').close();
  $('goalBox').addEventListener('close', () => clearInterval(timer));

  return {
    async load() {
      const mine = ++visit;
      goals = {}; ready = false;
      const got = await store.goals().catch(() => null);
      if (mine !== visit || !got) return;
      goals = got; ready = true;
      if ($('goalBox').open) draw();
    },
    clear() { visit++; goals = {}; ready = false; if ($('goalBox').open) $('goalBox').close(); },
  };
})();
