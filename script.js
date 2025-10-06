/* Minimal JS to emulate the React component behavior (image upload, preview, mock analysis, markdown render) */
(() => {
  const el = (id) => document.getElementById(id);
  const sidebar = document.querySelector('.sidebar');
  const toggleHistory = el('toggleHistory');
  const closeHistory = el('closeHistory');
  const newConvBtn = el('newConv');
  const conversationsList = el('conversations');
  const messagesEl = el('messages');
  const inputText = el('inputText');
  const sendBtn = el('sendBtn');
  const imageUpload = el('imageUpload');
  const previewImages = el('previewImages');
  const themeToggle = el('themeToggle');
  const fileImport = el('fileImport');
  const importBtn = el('importBtn');
  const exportBtn = el('exportBtn');

  let selectedImages = [];
  let messages = [];
  let conversations = JSON.parse(localStorage.getItem('linux_ai_convs')||'[]');

  function openSidebar() { sidebar.classList.add('open'); }
  function closeSidebar(){ sidebar.classList.remove('open'); }

  toggleHistory.addEventListener('click', ()=> sidebar.classList.contains('open') ? closeSidebar() : openSidebar());
  closeHistory && closeHistory.addEventListener('click', closeSidebar);

  newConvBtn.addEventListener('click', ()=> {
    messages = [{
      type: 'assistant',
      content: "🐧 **Assistant Linux Expert avec Analyse d'Images**\n\n**Capacités activées :**\n\n* 📸 **Analyse d'images** : Screenshots d'erreurs, configs, logs\n* 💻 **Expertise Linux** : Debian, Ubuntu, RHEL, Arch, etc.\n\n**Pour commencer :** Ajoutez une image ou écrivez votre question."
    }];
    saveAndRender();
    closeSidebar();
  });

  function saveConversations(){
    localStorage.setItem('linux_ai_convs', JSON.stringify(conversations));
  }

  function renderConversations(){
    conversationsList.innerHTML = '';
    conversations.filter(c=>c.messages && c.messages.length>1).forEach(conv=>{
      const d = document.createElement('div');
      d.className='conv-item';
      d.innerHTML = `<div><div class="conv-title">${conv.title||'Session'}</div><div class="conv-date">${new Date(conv.date).toLocaleString()}</div></div>
      <button class="icon-btn del">🗑</button>`;
      d.addEventListener('click', ()=>{ messages = conv.messages; saveAndRender(); closeSidebar(); });
      d.querySelector('.del').addEventListener('click', (e)=>{ e.stopPropagation(); conversations = conversations.filter(cc=>cc.id!==conv.id); saveConversations(); renderConversations(); });
      conversationsList.appendChild(d);
    });
  }

  function saveAndRender(){
    // auto title
    const conv = { id: Date.now(), title: 'Nouvelle session', date: new Date().toISOString(), messages };
    if (messages.length>1){
      const firstUser = messages.find(m=>m.type==='user');
      if(firstUser && firstUser.text) conv.title = firstUser.text.slice(0,30) + (firstUser.text.length>30?'...':'');
    }
    // replace or add
    conversations = [conv, ...conversations.filter(c=>c.messages && c.messages.length>1)];
    saveConversations();
    renderMessages();
    renderConversations();
  }

  function renderMessages(){
    messagesEl.innerHTML = '';
    messages.forEach(msg=>{
      const template = document.getElementById('message-template');
      const node = template.content.cloneNode(true);
      const container = node.querySelector('.message');
      if (msg.type==='user') container.classList.add('user');
      const content = node.querySelector('.content');
      if (msg.type==='user'){
        if (msg.images && msg.images.length){
          const wrap = document.createElement('div');
          wrap.className='images-wrap';
          msg.images.forEach(im=>{
            const img = document.createElement('img');
            img.src = im.data; img.alt = im.name; img.style.width='120px'; img.style.height='120px'; img.style.objectFit='cover'; img.style.borderRadius='8px'; img.style.margin='6px';
            wrap.appendChild(img);
          });
          content.appendChild(wrap);
        }
        const p = document.createElement('p'); p.textContent = msg.text || ''; content.appendChild(p);
      } else {
        // markdown render
        content.innerHTML = renderMarkdown(msg.content || '');
        // attach copy handlers to code blocks
        content.querySelectorAll('pre.code-block').forEach(pre=>{
          const btn = document.createElement('button'); btn.textContent='Copier'; btn.className='copy-btn';
          btn.addEventListener('click', ()=>{ navigator.clipboard.writeText(pre.textContent); btn.textContent='✓'; setTimeout(()=>btn.textContent='Copier',1500);});
          pre.parentNode.insertBefore(btn, pre.nextSibling);
        });
      }
      messagesEl.appendChild(node);
    });
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function renderMarkdown(md){
    // simple support for headings, bold, inline code, code fences, lists, horizontal rules
    // handle code fences
    const parts = md.split('```');
    let html = '';
    parts.forEach((part, idx)=>{
      if (idx%2===1){
        // code
        html += `<pre class="code-block">${escapeHtml(part)}</pre>`;
      } else {
        // normal markdown lines
        const lines = part.split(/\r?\n/).filter(l=>l.trim()!=='');
        lines.forEach(line=>{
          if (line.startsWith('## ')) html += `<h2 class="md-h2">${escapeHtml(line.substring(3))}</h2>`;
          else if (line.startsWith('### ')) html += `<h3 class="md-h3">${escapeHtml(line.substring(4))}</h3>`;
          else if (/^(\*|-|✓)\s/.test(line)) html += `<li>${escapeHtml(line.substring(2))}</li>`;
          else if (line.startsWith('---')) html += `<hr/>`;
          else html += `<p>${escapeInlineMarkdown(line)}</p>`;
        });
      }
    });
    return html;
  }

  function escapeHtml(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function escapeInlineMarkdown(s){
    return escapeHtml(s).replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/`(.*?)`/g,'<code>$1</code>');
  }

  sendBtn.addEventListener('click', async ()=>{
    const text = inputText.value.trim();
    if (!text && selectedImages.length===0) return;
    const userMsg = { type:'user', text, images: selectedImages.length?selectedImages: null, timestamp: new Date().toISOString() };
    messages.push(userMsg);
    selectedImages = []; previewImages.innerHTML='';
    inputText.value='';
    renderMessages();
    // simulate analysis
    const assistant = await mockAnalyze();
    messages.push({ type:'assistant', content: assistant, timestamp: new Date().toISOString() });
    saveAndRender();
  });

  imageUpload.addEventListener('change', (e)=>{
    const files = Array.from(e.target.files).filter(f=>f.type.startsWith('image/'));
    files.forEach(file=>{
      const reader = new FileReader();
      reader.onload = (ev)=>{
        const imgObj = { id: Date.now()+Math.random(), name: file.name, data: ev.target.result };
        selectedImages.push(imgObj);
        const wrap = document.createElement('div'); wrap.className='img-wrap';
        const img = document.createElement('img'); img.src = imgObj.data;
        const btn = document.createElement('button'); btn.className='remove-btn'; btn.textContent='✕';
        btn.addEventListener('click', ()=>{ selectedImages = selectedImages.filter(i=>i.id!==imgObj.id); wrap.remove(); });
        wrap.appendChild(img); wrap.appendChild(btn);
        previewImages.appendChild(wrap);
      };
      reader.readAsDataURL(file);
    });
    e.target.value='';
  });

  function delay(ms){ return new Promise(res=>setTimeout(res,ms)); }
  async function mockAnalyze(){
    // random sample scenarios from original code
    const scenarios = [
      { type:'permission_error', text: `## 🔍 ANALYSE COMPLÉTÉE\n\n**Erreur détectée** : \`Permission denied\` lors de l'exécution\n\n**Diagnostic** : Le fichier/commande nécessite des privilèges élevés ou appartient à un autre utilisateur.\n\n---\n\n### ✅ Solution 1 : Élévation de privilèges (Recommandée)\n\`\`\`bash\nsudo chmod +x /chemin/vers/script.sh\nsudo ./script.sh\n\`\`\`` },
      { type:'network_error', text: `## 🔍 DIAGNOSTIC RÉSEAU\n\n**Problème détecté** : Erreur de connexion réseau\n\n### ✅ Étape 1 : Vérification connectivité\n\`\`\`bash\nip addr show\nping -c 4 8.8.8.8\n\`\`\`` }
    ];
    await delay(1200);
    return scenarios[Math.floor(Math.random()*scenarios.length)].text;
  }

  // theme toggle
  themeToggle.addEventListener('click', ()=>{
    document.body.classList.toggle('dark');
    themeToggle.textContent = document.body.classList.contains('dark') ? '🌙' : '☀️';
  });

  // import / export
  exportBtn.addEventListener('click', ()=>{
    const data = JSON.stringify(conversations, null, 2);
    const blob = new Blob([data], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download='conversations.json'; a.click();
    URL.revokeObjectURL(url);
  });

  importBtn.addEventListener('click', ()=> fileImport.click());
  fileImport.addEventListener('change', (e)=>{
    const f = e.target.files[0]; if(!f) return;
    const r = new FileReader();
    r.onload = (ev)=>{ try{ conversations = JSON.parse(ev.target.result); saveConversations(); renderConversations(); alert('Import OK'); }catch(err){alert('Fichier invalide');} };
    r.readAsText(f); fileImport.value='';
  });

  // initialize
  if (!conversations || !conversations.length) {
    messages = [{
      type:'assistant',
      content: "🐧 **Assistant Linux Expert avec Analyse d'Images**\n\n**Capacités activées :**\n\n* 📸 **Analyse d'images** : Screenshots d'erreurs, configs, logs\n* 💻 **Expertise Linux** : Debian, Ubuntu, RHEL, Arch, etc.\n\n**Pour commencer :** Ajoutez une image ou écrivez votre question."
    }];
    saveAndRender();
  } else {
    // load first conv
    messages = conversations[0].messages || [];
    renderMessages();
    renderConversations();
  }
})();
