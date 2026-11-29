/* =====================================================================
   START + FINAL SURVEY — Graphic Design tutor training (pt-BR)
   Loaded right AFTER the inline engine of graphic_design_training_PT.html (it reads its globals:
   MODULES, STORE, TRAINING_ID, TRAINING_LANG, DEV_ALLOWED, openModule, startQuiz, isPassed).

   - Start survey: a blocking pop-up when the training opens. The training can't be used until it is sent.
   - Final survey: a section at the end of the LAST module (Module 8 · QA), before its quiz.
     The quiz of that module stays locked until the survey is sent, so "completed" reaches the LMS
     (and the Digital Skill Test unlocks) only after the final survey.
   - Each survey is sent once per browser (memory + localStorage + sessionStorage, via the engine's STORE).
   - With ?dev=1&tdkey=<TD review key> a "skip (dev)" link closes the surveys without sending anything
     (same review key as shared/td-gate.js; ?dev=1 alone does nothing).
   - Question ids and answer codes are NOT translated: they are the columns/values of the Google Sheet.
   - The e-mail of the start survey is also saved as 'kl-m0-identity', so shared/td-time.js
     sends it to the TD time sheet instead of a random browser id.
   ===================================================================== */
(function(){
  'use strict';
  /* ---------- CONFIG ----------
     Paste here the Web App URL (ends in /exec) of the Apps Script of your surveys Google Sheet.
     Empty = answers are not sent: the payload is logged in the console and the survey still closes/unlocks. */
  var SURVEY_URL = 'https://script.google.com/macros/s/AKfycbxdtM5f4LqjjkU5GEY_uJbI04Ze-t4KaJkpCDa_PuP0fVACgor0tRSqWmXqjPQY4mBpXw/exec';
  var COURSE_NAME = 'Graphic Design — Tutor training (BR)';
  var REGION = 'brazil';                       // this version is only for Brazil: the region is not asked
  var MIN_OPEN = 10;
  // Any valid e-mail (candidates may not have a Kodland e-mail yet).
  // To accept only Kodland e-mails, use:  /^[^@\s]+@kodland\.[a-z.]+$/i
  var EMAIL_RX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  /* ---------- questions ---------- [id, type, key]  types: choice | list | scale | open */
  var START = [['feeling','choice','feel'], ['design_experience','list','design'], ['teaching_experience','list','teach'],
               ['figma_before','scale','comfort'], ['confidence_before','scale','conf'], ['comment','open']];
  var FINAL = [['feeling','choice','feel'], ['confidence_after','scale','conf'], ['tools_after','scale','conf'],
               ['ready_first_lesson','list','ready'], ['hardest_module','list','modules'], ['clarity','scale','clear'],
               ['duration','list','dur'], ['improve','open'], ['final_comment','open']];
  var CODES = {
    feel:   ['curious','calm','worried','overwhelmed','insecure','excited','anxious'],
    design: ['professional','projects','hobby','none'],
    teach:  ['online','in_person','both','not_yet'],
    ready:  ['fully','mostly','not_sure','need_support'],
    dur:    ['too_short','just_right','too_long']
  };
  var FEEL_ICONS = ['🤔','😌','😟','😵','😕','🤩','😰'];

  /* ---------- texts (pt-BR) ---------- */
  var X = {
    start: { title:"Antes de começar: um check-in rápido", intro:"Não há respostas certas ou erradas. As suas respostas ajudam a equipe a apoiar você melhor. Envie-as para abrir o treinamento." },
    final: { title:"Antes de terminar: como você se sente agora?", intro:"Isto não é um teste — não há respostas certas ou erradas. As suas respostas nos ajudam a melhorar o treinamento e o apoio que oferecemos aos tutores. Envie-as para desbloquear o quiz deste módulo.", lockMsg:"🔒 Envie a pesquisa acima para desbloquear o quiz do módulo.", unlocked:"O quiz do módulo já está desbloqueado." },
    s: { emailLabel:"Seu e-mail", emailPlaceholder:"seu.nome@email.com", emailError:"Escreva um e-mail válido.", missing:"Responda a todas as perguntas para continuar.", minChars:"Escreva pelo menos 10 caracteres.", send:"Enviar minhas respostas", sending:"Enviando…", thanks:"✅ <b>Obrigado!</b> As suas respostas foram enviadas.", openPlaceholder:"Escreva o que quiser…", skip:"Pular (dev)" },
    q: {
      start_feeling:"Como você se sente ao começar o treinamento de tutores de Design Gráfico?",
      design_experience:"Quanta experiência você tem com design gráfico?",
      teaching_experience:"Você já deu aulas para crianças ou adolescentes?",
      figma_before:"Quão à vontade você se sente ao usar o Figma?",
      confidence_before:"Antes de começar, quão confiante você se sente para dar aulas de Design Gráfico para alunos de 13 a 17 anos?",
      comment:"Gostaria de compartilhar alguma coisa antes de começar o treinamento?",
      final_feeling:"Como você se sente agora que concluiu o treinamento?",
      confidence_after:"Agora, quão confiante você se sente para dar aulas de Design Gráfico para alunos de 13 a 17 anos?",
      tools_after:"Quão confiante você se sente ao usar o Figma e o Photopea durante as aulas?",
      ready_first_lesson:"Você se sente preparado(a) para planejar e dar sua primeira aula (M1L1)?",
      hardest_module:"Qual módulo foi o mais desafiador para você?",
      clarity:"O quanto o treinamento foi claro e fácil de acompanhar?",
      duration:"Como você avalia a duração do treinamento?",
      improve:"Você mudaria ou melhoraria alguma coisa no treinamento?",
      final_comment:"Gostaria de compartilhar mais alguma coisa sobre o treinamento?"
    },
    feel:   ["Curioso(a)","Tranquilo(a)","Preocupado(a)","Sobrecarregado(a)","Inseguro(a)","Entusiasmado(a)","Ansioso(a)"],
    design: ["Trabalho (ou já trabalhei) como designer","Já fiz projetos de design, mas não profissionalmente","Tenho um pouco de experiência, como hobby","Ainda não tenho experiência"],
    teach:  ["Sim, online","Sim, presencialmente","Sim, das duas formas","Ainda não"],
    ready:  ["Sim, totalmente preparado(a)","Em grande parte, mas gostaria de praticar mais algumas coisas","Não tenho certeza","Não, preciso de mais suporte"],
    dur:    ["Muito curto","Adequado","Muito longo"],
    // ends of each 1–5 scale
    comfort:["Não me sinto à vontade","Sinto-me totalmente à vontade"],
    conf:   ["Nada confiante","Totalmente confiante"],
    clear:  ["Nada claro","Totalmente claro"]
  };

  /* ---------- helpers ---------- */
  var MEM = {};
  function store(k, v){                        // the engine's STORE when present; otherwise the same safe pattern
    if (window.STORE && typeof STORE.get === 'function'){ if (v === undefined) return STORE.get(k); STORE.set(k, v); return; }
    var A = []; try { A.push(window.localStorage); } catch(e){} try { A.push(window.sessionStorage); } catch(e){}
    var i, x;
    if (v === undefined){ for (i = 0; i < A.length; i++){ try { x = A[i].getItem(k); if (x !== null) return x; } catch(e){} } return Object.prototype.hasOwnProperty.call(MEM, k) ? MEM[k] : null; }
    v = String(v); MEM[k] = v; for (i = 0; i < A.length; i++){ try { A[i].setItem(k, v); } catch(e){} }
  }
  function esc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function each(list, fn){ Array.prototype.forEach.call(list, fn); }
  function g(fn, d){ try { var v = fn(); return v === undefined ? d : v; } catch(e){ return d; } }
  // Review mode = ?dev=1 AND the TD review key (?tdkey=...), checked with the same hash as shared/td-gate.js.
  // Without the key, ?dev=1 does nothing here either, so tutors can't skip the surveys.
  var DEV_KEY_HASH = '28ee6amva3o';
  function cyrb53(str){ var h1 = 0xdeadbeef, h2 = 0x41c6ce57, i, ch; for (i = 0; i < str.length; i++){ ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507); h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); }
  function reviewKeyOk(){
    var q = location.search; if (!/[?&]dev=1(&|$)/.test(q)) return false;
    var m = /[?&]tdkey=([^&]*)/.exec(q); if (!m) return false;
    try { return cyrb53(decodeURIComponent(m[1].replace(/\+/g, ' '))) === DEV_KEY_HASH; } catch(e){ return false; }
  }

  var css = '' +
  '.ksv-ov{position:fixed;inset:0;z-index:2147483000;background:rgba(17,17,17,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);overflow-y:auto;display:flex;justify-content:center;align-items:flex-start;padding:28px 16px}' +
  '.ksv{position:relative;width:100%;font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:var(--text,#111);background:var(--surface,#fff);border:2px solid var(--border,#D8F07A);border-radius:20px;box-shadow:0 10px 30px rgba(0,0,0,.12);padding:24px;text-align:left}' +
  '.ksv-ov .ksv{max-width:720px;margin:auto 0;animation:ksvin .35s ease}' +
  '.ksv-sec{margin:26px 0 18px}' +
  '.ksv *{box-sizing:border-box}' +
  '.ksv h2,.ksv h3{margin:0 0 6px;font-family:Nunito,sans-serif;font-weight:900;letter-spacing:-.02em;font-size:23px;line-height:1.2;color:var(--text,#111)}' +
  '.ksv-intro{margin:0;font-size:14.5px;line-height:1.6;color:var(--text2,#555)}' +
  '.ksv-id{margin:16px 0 6px}.ksv-id label{display:block;font-size:13px;font-weight:800;margin-bottom:6px}' +
  '.ksv-id input,.ksv-open{width:100%;font:inherit;font-size:15px;padding:11px 13px;border-radius:12px;border:2px solid var(--border,#D8F07A);background:var(--surface2,#F7FDE6);color:inherit}' +
  '.ksv-id input:focus,.ksv-open:focus{outline:none;border-color:#AEDD2E;box-shadow:0 0 0 3px rgba(196,240,70,.35)}' +
  '.ksv-open{min-height:80px;resize:vertical}' +
  '.ksv-q{border-top:1px solid var(--border,#E7EFCF);padding:14px 0 6px}' +
  '.ksv-q.miss .ksv-qt{color:#E5484D}' +
  '.ksv-qt{margin:0 0 10px;font-weight:700;font-size:15.5px;line-height:1.45}' +
  '.ksv-qt::before{content:"\\2605  ";color:#7FA80F}' +
  '.ksv-opts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
  '.ksv-opt{font:inherit;font-size:14.5px;font-weight:700;padding:9px 15px;border-radius:999px;border:2px solid var(--border,#D8F07A);background:var(--surface2,#F7FDE6);color:inherit;cursor:pointer;text-align:left;transition:transform .15s,border-color .15s,background .15s}' +
  '.ksv-opt:hover{border-color:#AEDD2E}' +
  '.ksv-opt.on{background:#C4F046;border-color:#AEDD2E;color:#111;transform:translateY(-1px)}' +
  '.ksv-list{flex-direction:column;align-items:stretch}.ksv-list .ksv-opt{border-radius:14px}' +
  '.ksv-scale .ksv-opt{width:46px;height:46px;padding:0;border-radius:14px;font-size:16px;text-align:center}' +
  '.ksv-scale small{font-size:12px;color:var(--text-muted,#6B6F7D);font-weight:700;max-width:130px;line-height:1.3}' +
  '.ksv-foot{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:18px}' +
  '.ksv-send{font:inherit;font-weight:800;font-size:15px;border:0;border-radius:999px;padding:13px 24px;background:#111;color:#fff;cursor:pointer}' +
  '.ksv-send:hover{background:#F03D9E}.ksv-send.off,.ksv-send.off:hover,.ksv-send:disabled{background:#D5D8DE;color:#8C909C}' +
  '.ksv .bad{border-color:#E5484D!important}' +
  '.ksv-hint{display:block;margin-top:6px;font-size:12.5px;font-weight:700;color:var(--text-muted,#6B6F7D)}.ksv-q.miss .ksv-hint{color:#E5484D}' +
  '.ksv-msg{font-size:14.5px;font-weight:600}.ksv-msg.err{color:#E5484D}' +
  '.ksv-skip{margin-left:auto;font-size:12.5px;font-weight:700;color:var(--text-muted,#6B6F7D);text-decoration:underline;background:none;border:0;cursor:pointer;font-family:inherit}' +
  '.ksv-done{border-radius:14px;padding:16px 18px;background:rgba(196,240,70,.22);border:2px solid #C4F046;font-size:16px;margin-top:10px}' +
  '.ksv-lock{margin:-26px auto 34px;text-align:center;font-weight:700;font-size:14px;color:#E5484D}' +
  '.ctabtn.ksv-locked{opacity:.45;cursor:not-allowed;transform:none!important}' +
  'html.ksv-lockpage,html.ksv-lockpage body{overflow:hidden!important}' +
  '@keyframes ksvin{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}' +
  '@media (max-width:700px){.ksv-ov{padding:12px 10px}.ksv{padding:18px}.ksv h2,.ksv h3{font-size:20px}.ksv-scale .ksv-opt{width:42px;height:42px}}';

  /* ---------- shared form ---------- */
  function moduleLabels(){ return MODULES.map(function(m){ return 'Módulo ' + m.id + ' · ' + m.title; }); }
  function moduleCodes(){ return MODULES.map(function(m){ return 'm' + m.id; }); }

  function formHTML(defs, isStart, email, dev){
    var qs = defs.map(function(d){
      var id = d[0], type = d[1], key = d[2], body, labels, codes;
      var text = X.q[id === 'feeling' ? (isStart ? 'start_feeling' : 'final_feeling') : id];
      if (type === 'open') body = '<textarea class="ksv-open" placeholder="' + esc(X.s.openPlaceholder) + '"></textarea><small class="ksv-hint"></small>';
      else if (type === 'scale') body = '<div class="ksv-opts ksv-scale"><small>1 = ' + esc(X[key][0]) + '</small>' +
          [1,2,3,4,5].map(function(n){ return '<button type="button" class="ksv-opt" data-v="' + n + '">' + n + '</button>'; }).join('') +
          '<small>5 = ' + esc(X[key][1]) + '</small></div>';
      else {
        labels = key === 'modules' ? moduleLabels() : X[key];
        codes  = key === 'modules' ? moduleCodes()  : CODES[key];
        body = '<div class="ksv-opts' + (type === 'list' ? ' ksv-list' : '') + '">' + labels.map(function(label, i){
          return '<button type="button" class="ksv-opt" data-v="' + esc(codes[i]) + '">' + (key === 'feel' ? FEEL_ICONS[i] + ' ' : '') + esc(label) + '</button>'; }).join('') + '</div>';
      }
      return '<div class="ksv-q" data-q="' + id + '" data-type="' + type + '"><p class="ksv-qt">' + esc(text) + '</p>' + body + '</div>';
    }).join('');
    return '<div class="ksv-body"><div class="ksv-id"><label>' + esc(X.s.emailLabel) + '</label>' +
      '<input type="email" class="ksv-email" placeholder="' + esc(X.s.emailPlaceholder) + '" value="' + esc(email) + '" autocomplete="email"></div>' + qs +
      '<div class="ksv-foot"><button type="button" class="ksv-send">' + esc(X.s.send) + '</button><span class="ksv-msg" aria-live="polite"></span>' +
      (dev ? '<button type="button" class="ksv-skip">' + esc(X.s.skip) + '</button>' : '') + '</div></div>';
  }

  // Every question is required; open answers need MIN_OPEN characters. Scales go as numbers.
  function wire(box, onSend, onSkip){
    var sendBtn = box.querySelector('.ksv-send'), msg = box.querySelector('.ksv-msg'), tried = false, busy = false;
    function check(){
      var emailEl = box.querySelector('.ksv-email'), email = emailEl.value.trim(), ok = EMAIL_RX.test(email), answers = {};
      emailEl.classList.toggle('bad', tried && !EMAIL_RX.test(email));
      each(box.querySelectorAll('.ksv-q'), function(q){
        var id = q.getAttribute('data-q'), type = q.getAttribute('data-type'), good;
        if (type === 'open'){
          var v = q.querySelector('textarea').value.trim(); good = v.length >= MIN_OPEN; answers[id] = v;
          q.querySelector('.ksv-hint').textContent = good ? '' : X.s.minChars + ' (' + v.length + '/' + MIN_OPEN + ')';
        } else {
          var on = q.querySelector('.ksv-opt.on'); good = !!on;
          if (on){ var val = on.getAttribute('data-v'); answers[id] = type === 'scale' ? Number(val) : val; }
        }
        q.classList.toggle('miss', tried && !good);
        if (!good) ok = false;
      });
      sendBtn.classList.toggle('off', !ok);
      if (ok && tried && !busy){ msg.className = 'ksv-msg'; msg.textContent = ''; }
      return ok ? { email:email, answers:answers } : null;
    }
    box.addEventListener('input', check);
    box.addEventListener('click', function(e){
      if (e.target.closest('.ksv-skip')){ onSkip(); return; }
      var o = e.target.closest('.ksv-opt');
      if (o){ each(o.closest('.ksv-q').querySelectorAll('.ksv-opt'), function(b){ b.classList.toggle('on', b === o); }); check(); return; }
      if (!e.target.closest('.ksv-send') || busy) return;
      tried = true; var r = check();
      if (!r){
        var em = box.querySelector('.ksv-email').value.trim();
        msg.className = 'ksv-msg err'; msg.textContent = !EMAIL_RX.test(em) ? X.s.emailError : X.s.missing;
        var m = box.querySelector('.bad, .ksv-q.miss'); if (m && m.scrollIntoView) m.scrollIntoView({ block:'center', behavior:'smooth' });
        return;
      }
      busy = true; sendBtn.disabled = true; msg.className = 'ksv-msg'; msg.textContent = X.s.sending;
      onSend(r.email, r.answers);
    });
    check();
  }

  function post(payload, done){
    var called = false;
    function finish(){ if (!called){ called = true; done(); } }
    if (!SURVEY_URL){ console.warn('[GD survey] SURVEY_URL is empty: answers not sent', payload); finish(); return; }
    try {
      // text/plain + no-cors: no CORS preflight with Apps Script (fire and forget)
      fetch(SURVEY_URL, { method:'POST', mode:'no-cors', headers:{ 'Content-Type':'text/plain;charset=utf-8' }, body:JSON.stringify(payload) }).then(finish, finish);
      setTimeout(finish, 6000);
    } catch(err){ finish(); }
  }

  function init(){
    if (typeof MODULES === 'undefined' || !MODULES.length || typeof startQuiz !== 'function' || typeof openModule !== 'function') return;
    var ID = g(function(){ return TRAINING_ID; }, 'gd-tutor-training');
    var LANG = g(function(){ return TRAINING_LANG; }, 'pt');
    var DEV = reviewKeyOk();   // "skip (dev)" only with ?dev=1&tdkey=<key> — same review key as shared/td-gate.js
    var KEY_START = 'kl-start-survey-' + ID, KEY_FINAL = 'kl-final-survey-' + ID;
    var LAST = MODULES[MODULES.length - 1];

    var st = document.createElement('style'); st.id = 'ksv-style'; st.textContent = css; document.head.appendChild(st);

    function savedEmail(){
      var keys = [KEY_START, KEY_FINAL], i, s;
      for (i = 0; i < keys.length; i++){ try { s = JSON.parse(store(keys[i]) || 'null'); if (s && s.email) return s.email; } catch(e){} }
      return '';
    }
    function payloadOf(survey, email, answers){
      var p = { survey:survey, training:ID, course:COURSE_NAME, lang:LANG, email:email, region:REGION, sent_at:new Date().toISOString() };
      Object.keys(answers).forEach(function(k){ p[k] = answers[k]; });
      return p;
    }
    function finalDone(){ return !!store(KEY_FINAL); }

    /* ----- START SURVEY: blocking pop-up ----- */
    function startSurvey(){
      if (store(KEY_START) || document.querySelector('.ksv-ov')) return;
      var ov = document.createElement('div');
      ov.className = 'ksv-ov'; ov.setAttribute('role','dialog'); ov.setAttribute('aria-modal','true'); ov.setAttribute('lang','pt-BR');
      ov.innerHTML = '<div class="ksv"><h2>' + esc(X.start.title) + '</h2><p class="ksv-intro">' + esc(X.start.intro) + '</p>' + formHTML(START, true, savedEmail(), DEV) + '</div>';
      var inerted = [];
      each(document.body.children, function(el){
        if (el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE' && !el.hasAttribute('inert')){ el.setAttribute('inert',''); el.setAttribute('aria-hidden','true'); inerted.push(el); }
      });
      document.documentElement.classList.add('ksv-lockpage');
      document.body.appendChild(ov);
      function close(){
        inerted.forEach(function(el){ el.removeAttribute('inert'); el.removeAttribute('aria-hidden'); });
        document.documentElement.classList.remove('ksv-lockpage');
        if (ov.parentNode) ov.parentNode.removeChild(ov);
      }
      ov.addEventListener('keydown', function(e){ if (e.key === 'Escape') e.preventDefault(); });
      wire(ov, function(email, answers){
        var p = payloadOf('start', email, answers);
        post(p, function(){
          store(KEY_START, JSON.stringify(p));
          store('kl-m0-identity', JSON.stringify({ email:email, region:REGION }));   // read by shared/td-time.js
          ov.querySelector('.ksv-body').innerHTML = '<div class="ksv-done">' + X.s.thanks + '</div>';
          setTimeout(close, 1800);
        });
      }, function(){ window.__ksvStartSkipped = true; close(); });   // dev only: skip without sending (for this visit)
    }

    /* ----- FINAL SURVEY: section at the end of the last module, before its quiz ----- */
    function addFinal(){
      var body = document.getElementById('cbody'); if (!body || document.getElementById('ksvFinal')) return;
      var cta = body.querySelector('.ctabtn'); if (!cta) return;
      var anchor = cta.previousElementSibling && cta.previousElementSibling.tagName === 'HR' ? cta.previousElementSibling : cta;
      var sec = document.createElement('div'); sec.id = 'ksvFinal'; sec.className = 'ksv ksv-sec';
      var head = '<h3>' + esc(X.final.title) + '</h3><p class="ksv-intro">' + esc(X.final.intro) + '</p>';
      body.insertBefore(sec, anchor);
      if (finalDone() || g(function(){ return P.dev; }, false)){ sec.innerHTML = head + '<div class="ksv-done">' + X.s.thanks + ' ' + esc(X.final.unlocked) + '</div>'; return; }
      sec.innerHTML = head + formHTML(FINAL, false, savedEmail(), DEV);
      cta.classList.add('ksv-locked');
      var lock = document.createElement('div'); lock.className = 'ksv-lock'; lock.id = 'ksvLock'; lock.textContent = X.final.lockMsg;
      cta.parentNode.insertBefore(lock, cta.nextSibling);
      function unlock(){ cta.classList.remove('ksv-locked'); if (lock.parentNode) lock.parentNode.removeChild(lock); }
      wire(sec, function(email, answers){
        var p = payloadOf('final', email, answers);
        post(p, function(){
          store(KEY_FINAL, JSON.stringify(p));
          sec.querySelector('.ksv-body').innerHTML = '<div class="ksv-done">' + X.s.thanks + ' ' + esc(X.final.unlocked) + '</div>';
          unlock();
        });
      }, function(){ sec.querySelector('.ksv-body').innerHTML = '<div class="ksv-done">Dev: pesquisa pulada.</div>'; unlock(); window.__ksvFinalSkipped = true; });
    }

    // The quiz of the last module opens only after the final survey (dev mode / skip: always open).
    var origQuiz = window.startQuiz;
    window.startQuiz = function(id){
      if (id === LAST.id && !finalDone() && !window.__ksvFinalSkipped && !g(function(){ return P.dev; }, false)){
        var s = document.getElementById('ksvFinal'); if (s && s.scrollIntoView) s.scrollIntoView({ behavior:'smooth', block:'start' });
        return;
      }
      return origQuiz.apply(this, arguments);
    };
    // Add the final survey whenever the last module is opened; block the modules until the start survey is sent.
    var origOpen = window.openModule;
    window.openModule = function(m){
      if (!store(KEY_START) && !window.__ksvStartSkipped){ startSurvey(); return; }
      var r = origOpen.apply(this, arguments);
      if (m && m.id === LAST.id) addFinal();
      return r;
    };

    startSurvey();
  }

  init();
})();
