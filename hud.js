// 状态栏扩展核心脚本
import { getContext, eventSource, event_types } from '../../../extensions.js';

// 默认初始状态（适配权谋剧情）
const DEFAULT_STATE = {
    era: '永宁三年',
    date: '四月十五日',
    time: '巳时（上午十时）',
    weather: '晴空万里，惠风和畅',
    location: '宁国-长安-皇城-东宫-承明殿-书房',
    scene: '承明殿书房内，光线透过高大精致的雕花窗棂，在名贵的波斯长绒地毯上投下明明暗暗的几何光斑。',
    player: {
        name: '李景',
        identity: '宁国太子，储君',
        desc: '身高约一米八，身姿挺拔，气宇轩昂。身着石青色绣暗金蟠龙纹样的储君常服。'
    },
    stats: {
        '圣眷': { value: 80, max: 100, color: '#ffd700' },
        '朝望': { value: 60, max: 100, color: '#7bed9f' },
        '势力': { value: 75, max: 100, color: '#70a1ff' },
        '军权': { value: 40, max: 100, color: '#ff6b81' }
    },
    relationships: {
        '上官婉凝': '青梅竹马/太子妃 · 好感80',
        '萧语嫣': '青梅竹马/暗恋者 · 好感80',
        '李明': '二皇子/竞争者 · 好感-30',
        '高忠': '心腹太监 · 好感90'
    },
    choices: [
        '继续批阅奏疏（短）',
        '派人查宇文泰的胜仗（短，支线）',
        '称病避开萧贵妃（短）',
        '微服去国子监（中，外出）'
    ],
    summary: '太子大婚在即，各方暗流涌动。上官婉凝三日后抵京，二皇子李明有异动，萧家、司徒家各有心思。'
};

let state = loadState();

function loadState() {
    try {
        const saved = localStorage.getItem('hud_state_data');
        if (saved) {
            const parsed = JSON.parse(saved);
            return deepMerge(DEFAULT_STATE, parsed);
        }
    } catch (e) { console.warn('读取状态失败', e); }
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function saveState() {
    try {
        localStorage.setItem('hud_state_data', JSON.stringify(state));
    } catch (e) { console.warn('保存状态失败', e); }
}

function deepMerge(target, source) {
    const result = { ...target };
    for (const key in source) {
        if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
            result[key] = deepMerge(target[key] || {}, source[key]);
        } else {
            result[key] = source[key];
        }
    }
    return result;
}

// 解析AI回复，更新状态
function parseStateFromMessage(text) {
    if (!text || typeof text !== 'string') return false;
    let updated = false;

    // 时间
    const timeMatch = text.match(/时间[:：]\s*([^\n]*)/);
    if (timeMatch) {
        const parts = timeMatch[1].split(/[-—]\s*/);
        if (parts.length >= 4) {
            state.era = parts[0].trim();
            state.date = parts[1].trim() + '-' + parts[2].trim();
            state.time = parts[3].trim();
            updated = true;
        }
    }

    // 天气
    const weatherMatch = text.match(/天气[:：]\s*([^\n]*)/);
    if (weatherMatch) {
        state.weather = weatherMatch[1].trim();
        updated = true;
    }

    // 位置
    const locMatch = text.match(/位置[:：]\s*([^\n]*)/);
    if (locMatch) {
        state.location = locMatch[1].trim();
        updated = true;
    }

    // 场景描述
    const sceneMatch = text.match(/场景描述[:：]\s*([^\n]*)/);
    if (sceneMatch) {
        state.scene = sceneMatch[1].trim();
        updated = true;
    }

    // 主角状态
    const nameMatch = text.match(/姓名[:：]\s*([^\n]*)/);
    if (nameMatch) {
        state.player.name = nameMatch[1].trim();
        updated = true;
    }
    const identityMatch = text.match(/身份[:：]\s*([^\n]*)/);
    if (identityMatch) {
        state.player.identity = identityMatch[1].trim();
        updated = true;
    }
    const descMatch = text.match(/(?:外貌|描写)[:：]\s*([^\n]*)/);
    if (descMatch) {
        state.player.desc = descMatch[1].trim();
        updated = true;
    }

    // 关系网
    const relMatches = text.match(/(?:^|\n)\s*[-•·]\s*([^(\n]+?)\s*[（(]([^）)]+)[）)]/g);
    if (relMatches) {
        const newRels = {};
        relMatches.forEach(line => {
            const clean = line.replace(/^[-•·]\s*/, '');
            const match = clean.match(/^([^（(]+)[（(]([^）)]+)[）)]/);
            if (match) {
                const name = match[1].trim();
                const info = match[2].trim();
                newRels[name] = info;
            }
        });
        if (Object.keys(newRels).length > 0) {
            state.relationships = newRels;
            updated = true;
        }
    }

    // 可选行动
    const choiceMatches = text.match(/(?:^|\n)\s*[-•·\d.]\s*(.{10,60}?)(?=\n|$)/g);
    if (choiceMatches && choiceMatches.length >= 2) {
        const newChoices = choiceMatches.map(c => c.replace(/^[-•·\d.]\s*/, '').trim()).filter(s => s.length > 5);
        if (newChoices.length > 0) {
            state.choices = newChoices.slice(0, 4);
            updated = true;
        }
    }

    // 剧情摘要
    const summaryMatch = text.match(/(?:剧情|故事)?摘要[:：]\s*([^\n]{5,})/);
    if (summaryMatch) {
        state.summary = summaryMatch[1].trim();
        updated = true;
    }

    if (updated) {
        saveState();
        renderHUD();
    }
    return updated;
}

// 渲染HUD面板
function renderHUD() {
    let panel = document.getElementById('state-hud-panel');
    if (!panel) {
        panel = document.createElement('div');
        panel.id = 'state-hud-panel';
        document.body.appendChild(panel);
    }

    let relHtml = '';
    for (const [name, info] of Object.entries(state.relationships)) {
        relHtml += `<div style="font-size:12px;color:#aabbcc;">• ${name}：${info}</div>`;
    }

    let statsHtml = '';
    for (const [label, data] of Object.entries(state.stats)) {
        const pct = Math.max(0, Math.min(100, (data.value / data.max) * 100));
        statsHtml += `
            <div class="hud-stat-bar">
                <span class="hud-stat-label">${label}</span>
                <div class="hud-stat-bar-bg">
                    <div class="hud-stat-bar-fill" style="width:${pct}%;background:${data.color};"></div>
                </div>
                <span class="hud-stat-value">${data.value}</span>
            </div>
        `;
    }

    let choicesHtml = '';
    state.choices.forEach((choice, idx) => {
        choicesHtml += `
            <button class="hud-choice-btn" data-choice="${idx}">${choice}</button>
        `;
    });

    panel.innerHTML = `
        <div class="hud-header">
            <span class="hud-era">${state.era}</span>
            <span class="hud-time">${state.date} · ${state.time}</span>
            <span class="hud-weather">☀ ${state.weather}</span>
        </div>
        <div class="hud-location">
            <strong>📍</strong> ${state.location}
        </div>

        <div class="hud-player">
            <span class="hud-player-name">${state.player.name}</span>
            <span class="hud-player-identity">${state.player.identity}</span>
            <div class="hud-player-desc">${state.player.desc}</div>
        </div>

        <div style="margin:6px 0;">
            ${statsHtml}
        </div>

        <div class="hud-details">
            <details>
                <summary>🗺️ 世界局势 · 关系网</summary>
                <div class="content">
                    <div style="color:#88aacc;font-weight:bold;">国家：宁国（长安）</div>
                    <div style="font-size:12px;color:#8899aa;">儒家礼制 · 表面稳定</div>
                    <div style="margin-top:6px;font-weight:bold;color:#88aacc;">关系网</div>
                    ${relHtml}
                </div>
            </details>
            <details>
                <summary>📜 剧情摘要</summary>
                <div class="content">${state.summary}</div>
            </details>
        </div>

        <div class="hud-choices">
            <div style="font-size:12px;color:#88aacc;margin-bottom:4px;">⚡ 可选行动</div>
            ${choicesHtml}
        </div>
    `;

    panel.querySelectorAll('.hud-choice-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const idx = parseInt(this.dataset.choice);
            const choiceText = state.choices[idx];
            if (choiceText) {
                const context = getContext();
                if (context && context.input) {
                    context.input.value = choiceText;
                    context.input.dispatchEvent(new Event('input'));
                    context.input.focus();
                } else {
                    const chatInput = document.querySelector('#send_textarea, textarea#chat-input');
                    if (chatInput) {
                        chatInput.value = choiceText;
                        chatInput.dispatchEvent(new Event('input'));
                        chatInput.focus();
                    }
                }
            }
        });
    });
}

// 监听事件
function init() {
    const context = getContext();
    if (!context) {
        console.warn('状态HUD: 等待上下文...');
        setTimeout(init, 1000);
        return;
    }

    eventSource.on(event_types.MESSAGE_RECEIVED, (data) => {
        if (data && data.message && typeof data.message === 'string') {
            parseStateFromMessage(data.message);
        }
    });

    eventSource.on(event_types.CHAT_CHANGED, () => {
        renderHUD();
    });

    renderHUD();
    console.log('✅ 权谋状态HUD扩展已加载');
}

init();
