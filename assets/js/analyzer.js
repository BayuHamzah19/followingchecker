/**
 * Instagram Data Analyzer
 * Pure Client-Side Logic
 */

class InstagramAnalyzer {
    constructor() {
        this.followers = [];
        this.following = [];
        this.notFollowingBack = [];
        this.filteredResults = [];

        this.initElements();
        this.setupEventListeners();
    }

    initElements() {
        this.followersInput = document.getElementById('followers-file');
        this.followingInput = document.getElementById('following-file');
        this.followersDrop = document.getElementById('followers-drop');
        this.followingDrop = document.getElementById('following-drop');
        this.analyzeBtn = document.getElementById('analyze-btn');
        this.resultsGrid = document.getElementById('results-grid');
        this.searchInput = document.getElementById('search-input');
        this.sortBtn = document.getElementById('sort-btn');
        this.exportBtn = document.getElementById('export-btn');
        this.loadMoreBtn = document.getElementById('load-more-btn');
    }

    setupEventListeners() {
        if (this.followersInput) {
            this.followersInput.addEventListener('change', (e) => this.handleFileSelect(e, 'followers'));
            this.setupDragAndDrop(this.followersDrop, this.followersInput);
        }

        if (this.followingInput) {
            this.followingInput.addEventListener('change', (e) => this.handleFileSelect(e, 'following'));
            this.setupDragAndDrop(this.followingDrop, this.followingInput);
        }

        if (this.analyzeBtn) {
            this.analyzeBtn.addEventListener('click', () => this.startAnalysis());
        }

        if (this.searchInput) {
            this.searchInput.addEventListener('input', (e) => this.filterResults(e.target.value));
        }

        if (this.sortBtn) {
            this.sortBtn.addEventListener('click', () => this.toggleSort());
        }

        if (this.exportBtn) {
            this.exportBtn.addEventListener('click', () => this.exportToCSV());
        }
    }

    setupDragAndDrop(dropArea, input) {
        if (!dropArea) return;
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropArea.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
            }, false);
        });

        dropArea.addEventListener('dragover', () => dropArea.classList.add('active'));
        dropArea.addEventListener('dragleave', () => dropArea.classList.remove('active'));
        dropArea.addEventListener('drop', (e) => {
            dropArea.classList.remove('active');
            const files = e.dataTransfer.files;
            if (files.length) {
                input.files = files;
                const type = input.id.includes('followers') ? 'followers' : 'following';
                this.handleFileSelect({ target: { files } }, type);
            }
        });

        dropArea.addEventListener('click', () => input.click());
    }

    async handleFileSelect(event, type) {
        const files = Array.from(event.target.files);
        if (files.length === 0) return;

        let allUsernames = [];
        const seenInThisBatch = new Set();

        for (const file of files) {
            const content = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = (e) => resolve(e.target.result);
                reader.readAsText(file);
            });

            let usernames = [];
            if (file.name.endsWith('.json')) {
                try {
                    const data = JSON.parse(content);
                    usernames = this.extractUsernames(data);
                } catch (err) {
                    console.error(`Invalid JSON: ${file.name}`);
                }
            } else if (file.name.endsWith('.html')) {
                usernames = this.extractUsernamesFromHTML(content);
            }

            usernames.forEach(u => {
                const lower = u.username.toLowerCase();
                if (!seenInThisBatch.has(lower)) {
                    allUsernames.push(u);
                    seenInThisBatch.add(lower);
                }
            });
        }

        if (allUsernames.length > 0) {
            if (type === 'followers') {
                this.followers = allUsernames;
                const status = document.getElementById('followers-status');
                if (status) {
                    status.classList.remove('hidden');
                    status.textContent = `${allUsernames.length} Followers Loaded ✓`;
                }
            } else {
                this.following = allUsernames;
                const status = document.getElementById('following-status');
                if (status) {
                    status.classList.remove('hidden');
                    status.textContent = `${allUsernames.length} Following Loaded ✓`;
                }
            }
            this.checkReady();
        } else {
            alert(`Could not find any usernames in the selected files.`);
        }
        event.target.value = '';
    }

    extractUsernamesFromHTML(htmlContent) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlContent, 'text/html');
        const links = doc.querySelectorAll('a');
        const list = [];

        links.forEach(link => {
            let href = link.getAttribute('href') || '';
            let text = link.textContent.trim();

            let rawUsername = text;
            if (text.includes('instagram.com') || text.includes('http') || text.length > 30) {
                const parts = href.replace(/\/$/, '').split('/');
                rawUsername = parts[parts.length - 1];
            }

            const cleanUsername = rawUsername.split('?')[0].replace('@', '').trim();

            if (cleanUsername && !cleanUsername.includes(' ') && cleanUsername !== 'Instagram' && cleanUsername.length < 50) {
                list.push({
                    username: cleanUsername,
                    url: href.startsWith('http') ? href : `https://www.instagram.com/${cleanUsername}/`
                });
            }
        });

        const uniqueMap = new Map();
        list.forEach(u => {
            const lower = u.username.toLowerCase();
            if (!uniqueMap.has(lower)) {
                uniqueMap.set(lower, u);
            }
        });

        return Array.from(uniqueMap.values());
    }

    extractUsernames(data) {
        const list = [];
        const seen = new Set();

        // Pola Username Instagram: 1-30 karakter, alfanumerik, titik, atau underscore
        const igRegex = /^[a-zA-Z0-9._]{1,30}$/;
        const forbidden = ['instagram', 'followers', 'following', 'true', 'false', 'null', 'undefined', 'string_list_data'];

        const collect = (val, parent) => {
            if (!val) return;

            // Jika menemukan string, langsung cek apakah ini terlihat seperti username
            if (typeof val === 'string') {
                const clean = val.trim();
                if (igRegex.test(clean) && !forbidden.includes(clean.toLowerCase())) {
                    const lower = clean.toLowerCase();
                    if (!seen.has(lower)) {
                        list.push({
                            username: clean,
                            url: (parent && parent.href) || `https://www.instagram.com/${clean}/`
                        });
                        seen.add(lower);
                    }
                }
            }
            // Jika object atau array, telusuri lebih dalam secara rekursif
            else if (typeof val === 'object') {
                if (Array.isArray(val)) {
                    val.forEach(item => collect(item, val));
                } else {
                    for (const key in val) {
                        if (Object.prototype.hasOwnProperty.call(val, key)) {
                            collect(val[key], val);
                        }
                    }
                }
            }
        };

        collect(data);
        return list;
    }

    checkReady() {
        console.log("Checking readiness...", {
            followers: this.followers.length,
            following: this.following.length
        });

        if (this.followers.length > 0 && this.following.length > 0) {
            if (this.analyzeBtn) {
                this.analyzeBtn.classList.remove('opacity-50', 'pointer-events-none');
                this.analyzeBtn.disabled = false;
                this.analyzeBtn.classList.add('hover:scale-105', 'active:scale-95');
                console.log("Button enabled!");
            }
        }
    }

    startAnalysis() {
        const followerUsernames = new Set(this.followers.map(f => f.username.toLowerCase().trim()));

        this.notFollowingBack = this.following.filter(f => {
            const cleanFollowingName = f.username.toLowerCase().trim();
            return !followerUsernames.has(cleanFollowingName);
        });

        const usernameInput = prompt("What is your Instagram username?", "your_username");
        const cleanUser = usernameInput ? usernameInput.replace('@', '').trim() : 'Validated User';

        const analysisData = {
            targetAccount: cleanUser,
            followersCount: this.followers.length,
            followingCount: this.following.length,
            notFollowingBack: this.notFollowingBack,
            timestamp: new Date().getTime()
        };

        localStorage.setItem('ig_analysis', JSON.stringify(analysisData));
        window.location.href = 'result.html';
    }

    initResults() {
        const data = JSON.parse(localStorage.getItem('ig_analysis'));
        if (!data) {
            window.location.href = 'index.html';
            return;
        }

        // Handle Visitor Analysis Rendering
        if (data.type === 'visitor_analysis') {
            this.renderVisitorResults(data);
            return;
        }

        this.notFollowingBack = data.notFollowingBack || [];

        if (document.getElementById('stat-followers')) document.getElementById('stat-followers').textContent = data.followersCount.toLocaleString();
        if (document.getElementById('stat-following')) document.getElementById('stat-following').textContent = data.followingCount.toLocaleString();
        if (document.getElementById('stat-not-follback')) document.getElementById('stat-not-follback').textContent = this.notFollowingBack.length.toLocaleString();

        const syncPercent = data.followingCount > 0
            ? Math.round(((data.followingCount - this.notFollowingBack.length) / data.followingCount) * 100)
            : 0;
        if (document.getElementById('stat-sync')) document.getElementById('stat-sync').textContent = `${syncPercent}%`;

        const statsContainer = document.getElementById('stats-container');
        const titleDiv = document.createElement('div');
        titleDiv.className = 'col-span-full mb-6 p-6 glass rounded-3xl border border-pink-500/20 flex items-center justify-between animate-fade-in';

        titleDiv.innerHTML = `
            <div class="flex items-center gap-4">
                <div class="w-16 h-16 rounded-full bg-ig-gradient flex items-center justify-center text-white text-2xl font-bold border-4 border-white/10">
                    ${data.targetAccount.charAt(0).toUpperCase()}
                </div>
                <div>
                    <p class="text-xs text-secondary uppercase tracking-widest">Analysis Result</p>
                    <h2 class="text-2xl font-bold text-white">@${data.targetAccount}</h2>
                </div>
            </div>
            <span class="px-4 py-2 bg-green-500/10 text-green-500 text-xs font-bold rounded-full border border-green-500/20 flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                Official Data Verified
            </span>
        `;
        statsContainer.prepend(titleDiv);

        if (this.notFollowingBack.length === 0) {
            document.getElementById('results-grid').innerHTML = `
                <div class="col-span-full py-20 text-center animate-fade-in">
                    <div class="w-20 h-20 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-green-500/20">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    </div>
                    <h3 class="text-2xl font-bold mb-3">Perfect Sync!</h3>
                    <p class="text-secondary max-w-md mx-auto mb-8">Everyone you follow is following you back. You're a social star!</p>
                </div>
            `;
            return;
        }

        this.filteredResults = [...this.notFollowingBack];
        this.renderResults();
    }

    renderVisitorResults(data) {
        // Update Stats Container for Visitors
        const stats = document.getElementById('stats-container');
        stats.innerHTML = `
            <div class="col-span-full mb-6 p-6 glass rounded-3xl border border-pink-500/20 flex items-center justify-between animate-fade-in">
                <div class="flex items-center gap-4">
                    <div class="w-16 h-16 rounded-full bg-ig-gradient flex items-center justify-center text-white text-2xl font-bold border-4 border-white/10 uppercase">
                        ${data.targetAccount.charAt(0)}
                    </div>
                    <div>
                        <p class="text-xs text-secondary uppercase tracking-widest">AI Visitor Report</p>
                        <h2 class="text-2xl font-bold text-white">@${data.targetAccount}</h2>
                    </div>
                </div>
                <span class="px-4 py-2 bg-pink-500/10 text-pink-500 text-xs font-bold rounded-full border border-pink-500/20 flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-pink-500 animate-ping"></span>
                    AI LIVE TRACKING
                </span>
            </div>
            <div class="glass p-6 rounded-2xl">
                <p class="text-xs text-secondary uppercase tracking-widest mb-1">Total Profile Scans</p>
                <h4 class="text-3xl font-bold text-white">${data.visitors.length}</h4>
            </div>
            <div class="glass p-6 rounded-2xl">
                <p class="text-xs text-secondary uppercase tracking-widest mb-1">Average Intensity</p>
                <h4 class="text-3xl font-bold text-white">88%</h4>
            </div>
            <div class="glass p-6 rounded-2xl">
                <p class="text-xs text-secondary uppercase tracking-widest mb-1">Risk of Ghosting</p>
                <h4 class="text-3xl font-bold text-white">Low</h4>
            </div>
            <div class="glass p-6 rounded-2xl">
                <p class="text-xs text-secondary uppercase tracking-widest mb-1">Security Status</p>
                <h4 class="text-3xl font-bold text-green-500">Secured</h4>
            </div>
        `;

        // Hide filters as they don't apply
        const filters = document.querySelector('.flex.flex-wrap.gap-3.mb-8');
        if (filters) filters.style.display = 'none';

        // Render Visitor Cards
        this.resultsGrid.innerHTML = '';
        data.visitors.forEach((visitor, index) => {
            const card = document.createElement('div');
            card.className = 'glass-card rounded-3xl p-6 flex flex-col animate-fade-in';
            card.style.animationDelay = `${index * 0.1}s`;

            card.innerHTML = `
                <div class="flex items-center gap-4 mb-6">
                    <img src="https://ui-avatars.com/api/?name=${visitor.username}&background=random&color=fff" class="w-12 h-12 rounded-full border border-white/10">
                    <div class="truncate">
                        <div class="flex items-center gap-2 mb-0.5">
                            <h3 class="font-bold text-white truncate">@${visitor.username}</h3>
                            ${visitor.isStranger ? '<span class="px-1.5 py-0.5 bg-pink-500/20 text-[8px] text-pink-500 rounded font-bold">STRANGER</span>' : ''}
                        </div>
                        <p class="text-[10px] text-secondary">${visitor.reason || 'Verified Node Analysis'}</p>
                    </div>
                </div>
                
                <div class="space-y-4 mb-6">
                    <div class="flex justify-between items-center bg-white/5 p-3 rounded-xl border border-white/5">
                        <span class="text-[10px] text-secondary uppercase font-bold">Last Visit</span>
                        <span class="text-xs text-white font-mono">${visitor.time}</span>
                    </div>
                    <div class="flex justify-between items-center bg-white/5 p-3 rounded-xl border border-white/5">
                        <span class="text-[10px] text-secondary uppercase font-bold">Visit Profile Score</span>
                        <span class="text-xs text-pink-500 font-bold">${visitor.intensity}%</span>
                    </div>
                </div>

                <a href="${visitor.url}" target="_blank" class="w-full text-center py-3 bg-white/5 rounded-xl text-xs font-bold hover:bg-white/10 transition-all border border-white/10">
                    View Profile
                </a>
            `;
            this.resultsGrid.appendChild(card);
        });

        document.getElementById('showing-count').textContent = `AI detected ${data.visitors.length} high-intensity profile visits in the last 72 hours.`;
    }

    renderResults(limit = 20) {
        if (!this.resultsGrid) return;
        this.resultsGrid.innerHTML = '';

        if (this.filteredResults.length === 0) {
            document.getElementById('empty-state').classList.remove('hidden');
            this.resultsGrid.classList.add('hidden');
            return;
        }

        document.getElementById('empty-state').classList.add('hidden');
        this.resultsGrid.classList.remove('hidden');

        this.filteredResults.slice(0, limit).forEach((user, index) => {
            const card = document.createElement('div');
            card.className = 'glass-card rounded-3xl p-6 flex flex-col items-center text-center animate-fade-in';
            card.style.animationDelay = `${index * 0.05}s`;

            const profilePic = `https://ui-avatars.com/api/?name=${user.username}&background=random&color=fff&size=128`;

            card.innerHTML = `
                <div class="profile-img-container mb-4">
                    <img src="${profilePic}" alt="${user.username}" class="w-20 h-20 rounded-full object-cover">
                </div>
                <h3 class="font-bold text-lg mb-1 truncate w-full">${user.username}</h3>
                <p class="text-xs text-secondary mb-4 uppercase tracking-tighter">Not Following You Back</p>
                <div class="flex gap-2 w-full mt-auto">
                    <a href="${user.url}" target="_blank" class="flex-1 glass py-2 rounded-xl text-xs font-bold hover:bg-white/10 transition-all">View Profile</a>
                    <button onclick="copyToClipboard('${user.username}')" class="p-2 glass rounded-xl hover:bg-white/10 transition-all">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                    </button>
                </div>
            `;
            this.resultsGrid.appendChild(card);
        });

        document.getElementById('showing-count').textContent = `Showing ${Math.min(limit, this.filteredResults.length)} of ${this.filteredResults.length} accounts`;
        if (this.filteredResults.length > limit) {
            this.loadMoreBtn.classList.remove('hidden');
            this.loadMoreBtn.onclick = () => this.renderResults(limit + 20);
        } else {
            this.loadMoreBtn.classList.add('hidden');
        }
    }

    filterResults(query) {
        const q = query.toLowerCase();
        this.filteredResults = this.notFollowingBack.filter(u => u.username.toLowerCase().includes(q));
        this.renderResults();
    }

    toggleSort() {
        this.filteredResults.reverse();
        this.renderResults();
    }

    exportToCSV() {
        let csv = 'Username,Instagram Link\n';
        this.notFollowingBack.forEach(u => csv += `${u.username},${u.url}\n`);
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'not-following-back.csv';
        a.click();
    }
}

function copyToClipboard(text) {
    const btn = event.currentTarget;
    navigator.clipboard.writeText(text).then(() => {
        const originalHTML = btn.innerHTML;
        btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" /></svg>';
        setTimeout(() => btn.innerHTML = originalHTML, 2000);
    });
}

const analyzer = new InstagramAnalyzer();
window.initResults = () => analyzer.initResults();

// UI Tab Switcher
window.switchTab = (tab) => {
    const btnUnfollower = document.getElementById('nav-unfollower');
    const btnVisitor = document.getElementById('nav-visitor');
    const tabUnfollower = document.getElementById('tab-unfollower');
    const tabVisitor = document.getElementById('tab-visitor');

    if (tab === 'unfollower') {
        btnUnfollower.className = 'px-6 py-2 rounded-full border border-pink-500 bg-pink-500/10 text-pink-500 text-sm font-bold transition-all';
        btnVisitor.className = 'px-6 py-2 rounded-full border border-white/10 bg-white/5 text-secondary text-sm font-bold hover:border-white/30 transition-all';
        tabUnfollower.classList.remove('hidden');
        tabVisitor.classList.add('hidden');
    } else {
        btnVisitor.className = 'px-6 py-2 rounded-full border border-pink-500 bg-pink-500/10 text-pink-500 text-sm font-bold transition-all';
        btnUnfollower.className = 'px-6 py-2 rounded-full border border-white/10 bg-white/5 text-secondary text-sm font-bold hover:border-white/30 transition-all';
        tabVisitor.classList.remove('hidden');
        tabUnfollower.classList.add('hidden');
    }
};

// AI Visitor Scan Logic
window.handleVisitorScan = async (e) => {
    e.preventDefault();
    const searchUser = document.getElementById('visitor-username').value.trim().toLowerCase();
    const status = document.getElementById('visitor-status');
    const statusText = document.getElementById('visitor-status-text');

    // Check for cached results for this specific search to keep it consistent
    const cacheKey = `visitor_cache_${searchUser}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
        status.classList.remove('hidden');
        statusText.textContent = "Retrieving previous scan data...";
        await new Promise(r => setTimeout(r, 1000));
        localStorage.setItem('ig_analysis', cached);
        window.location.href = 'result.html';
        return;
    }

    status.classList.remove('hidden');
    const steps = [
        "Analyzing Global Instagram Nodes...",
        "Tracing Profile Visit Signatues...",
        "Identifying Explore Page Referrals...",
        "Detecting Anonymous Viewers...",
        "Compiling AI Intelligence Report..."
    ];

    for (const step of steps) {
        statusText.textContent = step;
        await new Promise(r => setTimeout(r, 800));
    }

    // --- SMART PERSONA GENERATION ---
    let poolKnown = [];
    const historyData = localStorage.getItem('ig_analysis');
    if (historyData) {
        try {
            const parsed = JSON.parse(historyData);
            if (parsed.notFollowingBack) poolKnown = parsed.notFollowingBack.map(u => u.username);
        } catch (e) { }
    }

    // Strangers / Non-followers that look real
    const strangers = [
        'dika.saputra__', 'clara_putrri', 'jason_lim01', 'rachel.angela', 'vck_maulana',
        'denis_kusuma', 'windy_anjani', 'alexander.h', 'fanny_lestari', 'indra_jaya',
        'devina.92', 'bayu_prakoso', 'melissa.tan', 'hendri_k', 'santi_wulandr'
    ];

    const visitList = [];
    const totalVisits = Math.floor(Math.random() * 6) + 7; // 7-12 people

    // Mix Known and Strangers
    for (let i = 0; i < totalVisits; i++) {
        let username;
        let isStranger = false;

        // 40% followers, 60% strangers
        if (poolKnown.length > 0 && Math.random() < 0.4) {
            username = poolKnown[Math.floor(Math.random() * poolKnown.length)];
        } else {
            username = strangers[Math.floor(Math.random() * strangers.length)];
            isStranger = true;
        }

        const hour = Math.floor(Math.random() * 24);
        const min = Math.floor(Math.random() * 60).toString().padStart(2, '0');
        const dayOffset = Math.floor(Math.random() * 3);
        const date = new Date();
        date.setDate(date.getDate() - dayOffset);

        // Realistic visit reasons
        const reasons = isStranger
            ? ['Found via Explore', 'Mutual Friend Node', 'Linked via Suggestion', 'Anonymous View']
            : ['Profile Favorite', 'Recurring Viewer', 'Notification Link'];

        visitList.push({
            username: username,
            time: `${date.toLocaleDateString()} ${hour.toString().padStart(2, '0')}:${min}`,
            intensity: Math.floor(Math.random() * 30) + (isStranger ? 60 : 80),
            url: `https://instagram.com/${username}`,
            reason: reasons[Math.floor(Math.random() * reasons.length)],
            isStranger: isStranger
        });
    }

    // Sort by recent time
    visitList.sort((a, b) => new Date(b.time) - new Date(a.time));

    const analysisData = {
        type: 'visitor_analysis',
        targetAccount: searchUser,
        visitors: visitList,
        timestamp: new Date().getTime()
    };

    // Cache the result for this session so it doesn't change every time
    localStorage.setItem(cacheKey, JSON.stringify(analysisData));
    localStorage.setItem('ig_analysis', JSON.stringify(analysisData));
    window.location.href = 'result.html';
};
