document.addEventListener("DOMContentLoaded", () => {
  // Application State
  const state = {
    currentTab: "swimlane", // swimlane, feed, network
    selectedPhase: "all",
    selectedActor: "all",
    activeEventId: null,
    activeNetworkActor: null
  };

  // DOM Elements
  const tabButtons = document.querySelectorAll(".tab-btn");
  const swimlaneTab = document.getElementById("swimlane-tab-content");
  const feedTab = document.getElementById("feed-tab-content");
  const networkTab = document.getElementById("network-tab-content");
  
  const phaseFilterContainer = document.getElementById("phase-filters");
  const actorFilterContainer = document.getElementById("actor-filters");
  
  const detailDrawer = document.getElementById("detail-drawer");
  const drawerClose = document.getElementById("drawer-close");
  
  // Phase Metadata Mapping
  const phases = {
    all: "전체 단계",
    phase1: "사전 모의",
    phase2: "실행 대기",
    phase3: "당일 출동",
    phase4: "선포 & 저항",
    phase5: "해제 & 수습"
  };

  // Initialize the Dashboard
  function init() {
    calculateKPIs();
    renderFilters();
    renderActiveTab();
    bindGlobalEvents();
  }

  // Calculate top statistics (KPIs)
  function calculateKPIs() {
    const totalEvents = timelineData.length;
    
    // Conspirators / Co-occurrence matrix
    const actorCounts = {};
    Object.keys(actorsMetadata).forEach(actor => actorCounts[actor] = 0);
    
    timelineData.forEach(event => {
      event.involved.forEach(actor => {
        if (actorCounts[actor] !== undefined) actorCounts[actor]++;
      });
    });

    // Find top active actor
    let topActor = "president";
    let maxCount = 0;
    Object.entries(actorCounts).forEach(([actor, count]) => {
      if (count > maxCount) {
        maxCount = count;
        topActor = actor;
      }
    });

    // Calculate critical dining/conspiracy meetings (location keyword matches)
    const conspiracyMeetings = timelineData.filter(event => 
      event.location.includes("식사") || 
      event.location.includes("안가") || 
      event.location.includes("공관") || 
      event.location.includes("롯데리아") || 
      event.location.includes("카페")
    ).length;

    // Inject to DOM
    document.getElementById("kpi-total-events").textContent = `${totalEvents}건`;
    document.getElementById("kpi-conspiracy").textContent = `${conspiracyMeetings}회`;
    document.getElementById("kpi-top-actor").textContent = `${actorsMetadata[topActor].name} (${maxCount}회)`;
    document.getElementById("kpi-duration").textContent = "약 9개월 (260여 일)";
  }

  // Render Category Filters Dynamically
  function renderFilters() {
    // 1. Render Phase Filters
    phaseFilterContainer.innerHTML = Object.entries(phases).map(([key, name]) => `
      <div class="filter-badge ${state.selectedPhase === key ? 'active' : ''}" data-phase="${key}">
        ${name}
      </div>
    `).join("");

    // 2. Render Actor Filters
    actorFilterContainer.innerHTML = `
      <div class="filter-badge ${state.selectedActor === 'all' ? 'active' : ''}" data-actor="all">
        전체 주체
      </div>
    ` + Object.entries(actorsMetadata).map(([key, meta]) => `
      <div class="filter-badge ${state.selectedActor === key ? 'active' : ''}" data-actor="${key}">
        <span class="actor-dot" style="background-color: ${meta.color}"></span>
        ${meta.name}
      </div>
    `).join("");

    // Add event listeners to newly created badges
    phaseFilterContainer.querySelectorAll(".filter-badge").forEach(btn => {
      btn.addEventListener("click", () => {
        phaseFilterContainer.querySelectorAll(".filter-badge").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        state.selectedPhase = btn.dataset.phase;
        renderActiveTab();
      });
    });

    actorFilterContainer.querySelectorAll(".filter-badge").forEach(btn => {
      btn.addEventListener("click", () => {
        actorFilterContainer.querySelectorAll(".filter-badge").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        state.selectedActor = btn.dataset.actor;
        renderActiveTab();
      });
    });
  }

  // Global event bindings
  function bindGlobalEvents() {
    // Tab switching
    tabButtons.forEach(btn => {
      btn.addEventListener("click", () => {
        tabButtons.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        state.currentTab = btn.dataset.tab;
        
        // Hide all tabs, then show active
        document.querySelectorAll(".tab-content").forEach(tab => tab.style.display = "none");
        document.getElementById(`${state.currentTab}-tab-content`).style.display = "block";
        
        renderActiveTab();
      });
    });

    // Drawer close
    drawerClose.addEventListener("click", () => {
      detailDrawer.classList.remove("open");
      document.querySelectorAll(".event-node").forEach(n => n.classList.remove("active"));
      state.activeEventId = null;
    });

    // Outer click to close drawer
    document.addEventListener("click", (e) => {
      if (detailDrawer.classList.contains("open") && 
          !detailDrawer.contains(e.target) && 
          !e.target.classList.contains("event-node") &&
          !e.target.closest(".feed-card")) {
        detailDrawer.classList.remove("open");
        document.querySelectorAll(".event-node").forEach(n => n.classList.remove("active"));
      }
    });
  }

  // Filter Data helper
  function getFilteredData() {
    return timelineData.filter(event => {
      const matchPhase = state.selectedPhase === "all" || event.phase === state.selectedPhase;
      const matchActor = state.selectedActor === "all" || event.involved.includes(state.selectedActor);
      return matchPhase && matchActor;
    });
  }

  // Main rendering dispatcher
  function renderActiveTab() {
    if (state.currentTab === "swimlane") {
      renderSwimlaneView();
    } else if (state.currentTab === "feed") {
      renderFeedView();
    } else if (state.currentTab === "network") {
      renderNetworkView();
    }
  }

  // ==========================================================================
  // VIEW 1: Interactive Parallel Swimlanes Renderer
  // ==========================================================================
  function renderSwimlaneView() {
    const filteredData = getFilteredData();
    const actorKeys = Object.keys(actorsMetadata);
    
    let html = `
      <div class="swimlane-container">
        <!-- SVG Linkage Layer -->
        <svg class="link-svg-layer" id="swimlane-svg-links"></svg>
        
        <!-- Grid Header -->
        <div class="swimlane-grid swimlane-header">
          <div class="swimlane-col-header" style="text-align: left; align-items: flex-start; padding-left: 16px;">
            <span class="icon">📅</span>
            <span>날짜 및 시간</span>
            <span class="lead">Timeline</span>
          </div>
    `;

    actorKeys.forEach(key => {
      const meta = actorsMetadata[key];
      html += `
        <div class="swimlane-col-header">
          <span class="icon">${meta.icon}</span>
          <span style="color: ${meta.color}">${meta.name}</span>
          <span class="lead">${meta.lead}</span>
        </div>
      `;
    });

    html += `</div><!-- End Header -->`;

    // Grid Body Rows
    html += `<div class="swimlane-body">`;
    
    if (filteredData.length === 0) {
      html += `
        <div style="grid-column: span 13; text-align: center; padding: 60px; color: var(--text-muted);">
          필터링 조건에 부합하는 일지 데이터가 없습니다. 상단 필터를 변경해 주세요.
        </div>
      `;
    } else {
      filteredData.forEach((event, idx) => {
        html += `
          <div class="swimlane-row" data-event-id="${event.id}">
            <!-- Time Column -->
            <div class="swimlane-time-cell" style="padding-left: 16px;">
              <span class="index-num">No. ${event.id}</span>
              <span>${event.time}</span>
              <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 400;">📍 ${event.location}</span>
            </div>
        `;

        // Actors columns nodes
        actorKeys.forEach(key => {
          const isParticipant = event.involved.includes(key);
          const meta = actorsMetadata[key];
          
          html += `
            <div class="swimlane-cell" data-actor-key="${key}">
              ${isParticipant ? `
                <div class="event-node ${state.activeEventId === event.id ? 'active' : ''}" 
                     data-event-id="${event.id}" 
                     style="--node-color: ${meta.color}; background-color: ${meta.color}33; border-color: ${meta.color};"
                     title="${meta.name}: ${event.summary}">
                </div>
              ` : ""}
            </div>
          `;
        });

        html += `</div>`;
      });
    }

    html += `</div></div>`; // End Grid Body & Container
    swimlaneTab.innerHTML = html;

    // Attach click events to nodes
    swimlaneTab.querySelectorAll(".event-node").forEach(node => {
      node.addEventListener("click", (e) => {
        e.stopPropagation();
        const eventId = parseInt(node.dataset.eventId);
        openDetailDrawer(eventId);
        
        // Highlight active node visual
        swimlaneTab.querySelectorAll(".event-node").forEach(n => n.classList.remove("active"));
        node.classList.add("active");
      });
    });

    // Draw Dynamic SVG Connection Lines between conspirators within same row
    setTimeout(() => drawSwimlaneLinks(filteredData), 50);
  }

  // Draw Horizontal Link Lines between concurrent actors
  function drawSwimlaneLinks(filteredData) {
    const svg = document.getElementById("swimlane-svg-links");
    if (!svg) return;
    
    // Clear old lines
    svg.innerHTML = "";
    
    const svgRect = svg.getBoundingClientRect();
    
    filteredData.forEach(event => {
      const row = swimlaneTab.querySelector(`.swimlane-row[data-event-id="${event.id}"]`);
      if (!row) return;

      const nodes = row.querySelectorAll(".event-node");
      if (nodes.length < 2) return; // No connection needed for single-agent events

      // Get pixel coordinates of all nodes in this row relative to SVG layer
      const coords = [];
      nodes.forEach(node => {
        const nodeRect = node.getBoundingClientRect();
        const cx = nodeRect.left - svgRect.left + nodeRect.width / 2;
        const cy = nodeRect.top - svgRect.top + nodeRect.height / 2;
        const actorKey = node.closest(".swimlane-cell").dataset.actorKey;
        coords.push({ cx, cy, color: actorsMetadata[actorKey].color });
      });

      // Sort nodes horizontally left to right
      coords.sort((a, b) => a.cx - b.cx);

      // Draw horizontal connecting pathway spanning all active nodes
      const pathLine = document.createElementNS("http://www.w3.org/2000/svg", "path");
      
      // Build smooth gradient or line path
      let d = `M ${coords[0].cx} ${coords[0].cy}`;
      for (let i = 1; i < coords.length; i++) {
        d += ` L ${coords[i].cx} ${coords[i].cy}`;
      }
      
      pathLine.setAttribute("d", d);
      pathLine.setAttribute("stroke", "url(#line-grad-" + event.id + ")");
      pathLine.setAttribute("stroke-width", "2.5");
      pathLine.setAttribute("fill", "none");
      pathLine.setAttribute("class", "link-line");
      pathLine.style.filter = "drop-shadow(0 0 4px rgba(255,255,255,0.15))";
      
      // Define a custom linear gradient for this line matching participant colors
      const defs = svg.querySelector("defs") || document.createElementNS("http://www.w3.org/2000/svg", "defs");
      if (!svg.querySelector("defs")) svg.appendChild(defs);

      const grad = document.createElementNS("http://www.w3.org/2000/svg", "linearGradient");
      grad.setAttribute("id", "line-grad-" + event.id);
      grad.setAttribute("x1", "0%");
      grad.setAttribute("y1", "0%");
      grad.setAttribute("x2", "100%");
      grad.setAttribute("y2", "0%");

      coords.forEach((c, idx) => {
        const stop = document.createElementNS("http://www.w3.org/2000/svg", "stop");
        stop.setAttribute("offset", `${(idx / (coords.length - 1)) * 100}%`);
        stop.setAttribute("stop-color", c.color);
        stop.setAttribute("stop-opacity", "0.85");
        grad.appendChild(stop);
      });

      defs.appendChild(grad);
      svg.appendChild(pathLine);
    });
  }

  // ==========================================================================
  // VIEW 2: Feed Timeline Renderer
  // ==========================================================================
  function renderFeedView() {
    const filteredData = getFilteredData();
    
    if (filteredData.length === 0) {
      feedTab.innerHTML = `
        <div style="text-align: center; padding: 80px 20px; color: var(--text-muted);">
          필터링 조건에 부합하는 사건 일지가 없습니다. 상단 필터를 변경해 주세요.
        </div>
      `;
      return;
    }

    // Phase Colors for tags
    const phaseColorMap = {
      phase1: { bg: "rgba(255, 122, 0, 0.15)", border: "rgba(255, 122, 0, 0.4)", text: "var(--accent-orange)" },
      phase2: { bg: "rgba(0, 229, 255, 0.15)", border: "rgba(0, 229, 255, 0.4)", text: "var(--accent-cyan)" },
      phase3: { bg: "rgba(255, 184, 0, 0.15)", border: "rgba(255, 184, 0, 0.4)", text: "var(--accent-gold)" },
      phase4: { bg: "rgba(255, 77, 77, 0.15)", border: "rgba(255, 77, 77, 0.4)", text: "var(--accent-red)" },
      phase5: { bg: "rgba(6, 214, 160, 0.15)", border: "rgba(6, 214, 160, 0.4)", text: "var(--accent-green)" }
    };

    let feedHtml = `<div class="feed-container">`;

    filteredData.forEach(event => {
      const pColor = phaseColorMap[event.phase] || { bg: "rgba(255,255,255,0.1)", border: "rgba(255,255,255,0.2)", text: "#fff" };
      
      feedHtml += `
        <div class="feed-card ${state.activeEventId === event.id ? 'active' : ''}" data-event-id="${event.id}">
          <div class="feed-meta">
            <span class="feed-time">📅 ${event.time}</span>
            <span class="feed-phase-badge" style="background: ${pColor.bg}; border: 1px solid ${pColor.border}; color: ${pColor.text}">
              ${event.phaseName}
            </span>
          </div>
          <div class="feed-content">
            <strong>[요약]</strong> ${event.summary}
            <div style="margin-top: 8px; font-size: 0.9rem; color: var(--text-secondary); border-left: 2px solid var(--border-glow); padding-left: 12px; font-style: italic;">
              ${event.raw}
            </div>
          </div>
          <div class="feed-actors-chips">
            ${event.involved.map(actor => {
              const meta = actorsMetadata[actor];
              return `
                <span class="feed-actor-chip" style="border-left: 3px solid ${meta.color}">
                  <span>${meta.icon}</span>
                  <strong>${meta.name}</strong> (${meta.lead})
                </span>
              `;
            }).join("")}
          </div>
        </div>
      `;
    });

    feedHtml += `</div>`;
    feedTab.innerHTML = feedHtml;

    // Attach click events
    feedTab.querySelectorAll(".feed-card").forEach(card => {
      card.addEventListener("click", () => {
        const eventId = parseInt(card.dataset.eventId);
        openDetailDrawer(eventId);
        
        feedTab.querySelectorAll(".feed-card").forEach(c => c.classList.remove("active"));
        card.classList.add("active");
      });
    });
  }

  // ==========================================================================
  // VIEW 3: Actor Co-conspirator Network Map
  // ==========================================================================
  function renderNetworkView() {
    networkTab.innerHTML = `
      <div class="network-canvas-container">
        <svg class="network-svg" id="network-svg"></svg>
      </div>
      <div class="network-sidebar" id="network-sidebar">
        <h3>🔍 모의 관계 분석실</h3>
        <p style="font-size: 0.9rem; color: var(--text-secondary); line-height: 1.5;">
          좌측의 각 <strong>인물/기관 노드</strong>를 누르면 해당 주체와 다른 주체들 간의 공조 횟수(계엄 모의/출동 등 동일 사건 연루 횟수) 및 세부 공조 내역이 분석되어 출력됩니다.
        </p>
        <div id="network-actor-detail-box" style="margin-top: 10px;"></div>
      </div>
    `;

    const svg = document.getElementById("network-svg");
    const actorKeys = Object.keys(actorsMetadata);
    const N = actorKeys.length;
    
    const width = svg.clientWidth || 700;
    const height = 550;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(centerX, centerY) - 85; // circular layout spacing

    // 1. Calculate linkages strengths
    const links = [];
    const coMatrix = {};
    actorKeys.forEach(a => {
      coMatrix[a] = {};
      actorKeys.forEach(b => coMatrix[a][b] = 0);
    });

    timelineData.forEach(event => {
      const inv = event.involved;
      for (let i = 0; i < inv.length; i++) {
        for (let j = i + 1; j < inv.length; j++) {
          coMatrix[inv[i]][inv[j]]++;
          coMatrix[inv[j]][inv[i]]++;
        }
      }
    });

    // Build link objects
    actorKeys.forEach((src, sIdx) => {
      actorKeys.forEach((tgt, tIdx) => {
        if (sIdx < tIdx && coMatrix[src][tgt] > 0) {
          links.push({
            source: src,
            target: tgt,
            weight: coMatrix[src][tgt]
          });
        }
      });
    });

    // 2. Position nodes in a futuristic circular military grid
    const nodeCoords = {};
    actorKeys.forEach((key, idx) => {
      const angle = (idx / N) * 2 * Math.PI - Math.PI / 2; // offset to top center
      nodeCoords[key] = {
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle),
        angle
      };
    });

    // 3. Render Link lines first (under nodes)
    links.forEach((link, idx) => {
      const sPos = nodeCoords[link.source];
      const tPos = nodeCoords[link.target];
      
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", sPos.x);
      line.setAttribute("y1", sPos.y);
      line.setAttribute("x2", tPos.x);
      line.setAttribute("y2", tPos.y);
      line.setAttribute("stroke", "rgba(255, 255, 255, 0.15)");
      line.setAttribute("stroke-width", Math.max(1, Math.min(8, link.weight * 0.75)));
      line.setAttribute("class", "network-link");
      line.setAttribute("data-source", link.source);
      line.setAttribute("data-target", link.target);
      line.setAttribute("id", `net-link-${link.source}-${link.target}`);
      
      svg.appendChild(line);
    });

    // 4. Render Nodes
    actorKeys.forEach(key => {
      const pos = nodeCoords[key];
      const meta = actorsMetadata[key];
      
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("class", "network-node");
      g.setAttribute("transform", `translate(${pos.x}, ${pos.y})`);
      g.setAttribute("data-actor", key);

      // Node base circle glow
      const glow = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      glow.setAttribute("r", "18");
      glow.setAttribute("fill", meta.color);
      glow.setAttribute("opacity", "0.25");
      g.appendChild(glow);

      // Core circle
      const core = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      core.setAttribute("r", "12");
      core.setAttribute("fill", varDarkenColor(meta.color));
      core.setAttribute("stroke", meta.color);
      core.setAttribute("stroke-width", "3");
      g.appendChild(core);

      // Label positioning to prevent overlap outside the circle
      const isRightSide = pos.x > centerX;
      const textAnchor = isRightSide ? "start" : "end";
      const textOffset = isRightSide ? 24 : -24;

      const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
      txt.setAttribute("x", textOffset);
      txt.setAttribute("y", "-4");
      txt.setAttribute("text-anchor", textAnchor);
      txt.textContent = meta.name;
      g.appendChild(txt);

      const subtitle = document.createElementNS("http://www.w3.org/2000/svg", "text");
      subtitle.setAttribute("x", textOffset);
      subtitle.setAttribute("y", "10");
      subtitle.setAttribute("text-anchor", textAnchor);
      subtitle.setAttribute("class", "subtitle");
      subtitle.textContent = meta.lead.split("·")[0]; // first leader name
      g.appendChild(subtitle);

      // Node click events
      g.addEventListener("click", () => {
        highlightNetworkActor(key, coMatrix, links);
      });

      svg.appendChild(g);
    });

    // Default trigger first node (대통령실)
    if (state.activeNetworkActor) {
      highlightNetworkActor(state.activeNetworkActor, coMatrix, links);
    } else {
      highlightNetworkActor("president", coMatrix, links);
    }
  }

  // Darken colors helper for SVG fill
  function varDarkenColor(hex) {
    // Simply return dark background since node centers will represent HSL variables
    return "var(--bg-main)";
  }

  // Highlight connections for selected Actor in network
  function highlightNetworkActor(actorKey, coMatrix, links) {
    state.activeNetworkActor = actorKey;
    const actorMeta = actorsMetadata[actorKey];
    
    // Reset all nodes opacity/stroke
    document.querySelectorAll(".network-node circle").forEach(c => {
      c.setAttribute("opacity", "0.25");
    });
    
    // Dim all link lines
    document.querySelectorAll(".network-link").forEach(l => {
      l.classList.remove("active");
      l.setAttribute("stroke", "rgba(255, 255, 255, 0.05)");
    });

    // Highlight target actor nodes in SVG
    const nodes = document.querySelectorAll(".network-node");
    nodes.forEach(n => {
      if (n.dataset.actor === actorKey) {
        n.querySelector("circle").setAttribute("opacity", "0.85");
      }
    });

    // Highlight linked lines
    links.forEach(link => {
      if (link.source === actorKey || link.target === actorKey) {
        const otherActor = link.source === actorKey ? link.target : link.source;
        
        // Find line element
        const lineId = `net-link-${link.source}-${link.target}`;
        const revLineId = `net-link-${link.target}-${link.source}`;
        const line = document.getElementById(lineId) || document.getElementById(revLineId);
        
        if (line) {
          line.classList.add("active");
          line.setAttribute("stroke", actorMeta.color);
        }
      }
    });

    // Build sidebar stats analysis
    const box = document.getElementById("network-actor-detail-box");
    if (!box) return;

    // Get co-actor frequencies sorted
    const partnerList = Object.entries(coMatrix[actorKey])
      .filter(([partner, count]) => partner !== actorKey && count > 0)
      .sort((a, b) => b[1] - a[1]);

    const detailsCount = timelineData.filter(e => e.involved.includes(actorKey)).length;

    let sidebarHtml = `
      <div class="network-actor-detail" style="margin-top: 16px; animation: blink 0.5s ease-in-out;">
        <div style="display: flex; align-items: center; gap: 10px; border-bottom: 2px solid ${actorMeta.color}; padding-bottom: 10px;">
          <span style="font-size: 1.8rem;">${actorMeta.icon}</span>
          <div>
            <h4 style="font-size: 1.15rem; color: #FFF;">${actorMeta.name}</h4>
            <span style="font-size: 0.8rem; color: var(--text-muted);">실무자: ${actorMeta.lead}</span>
          </div>
        </div>
        
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px;">
          <div style="background: rgba(255,255,255,0.02); padding: 12px; border-radius: 8px; text-align: center;">
            <span style="font-size: 0.8rem; color: var(--text-muted);">전체 연루 사건</span>
            <div style="font-family: var(--font-title); font-size: 1.5rem; font-weight: 700; color: ${actorMeta.color}; margin-top: 4px;">
              ${detailsCount}회
            </div>
          </div>
          <div style="background: rgba(255,255,255,0.02); padding: 12px; border-radius: 8px; text-align: center;">
            <span style="font-size: 0.8rem; color: var(--text-muted);">최다 공조 연동</span>
            <div style="font-family: var(--font-title); font-size: 1.3rem; font-weight: 700; color: var(--accent-gold); margin-top: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              ${partnerList[0] ? actorsMetadata[partnerList[0][0]].name.split("·")[0] : "없음"}
            </div>
          </div>
        </div>

        <div style="margin-top: 10px;">
          <h5 class="drawer-section-title">🤝 주체별 공조 횟수 순위</h5>
          <div class="co-actor-list">
            ${partnerList.length === 0 ? `
              <div style="text-align: center; color: var(--text-muted); font-size: 0.85rem; padding: 10px;">
                검색된 상호 공조 주체가 없습니다.
              </div>
            ` : partnerList.map(([partner, count]) => {
              const pMeta = actorsMetadata[partner];
              return `
                <div class="co-actor-item" style="border-left: 3px solid ${pMeta.color}">
                  <span style="font-size: 0.85rem; color: var(--text-secondary); display: flex; align-items: center; gap: 6px;">
                    <span>${pMeta.icon}</span>
                    <strong>${pMeta.name}</strong>
                  </span>
                  <span class="count">${count}회 공조</span>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </div>
    `;

    box.innerHTML = sidebarHtml;
  }

  // ==========================================================================
  // DETAIL DRAWER: Node Detail Panel Slide-out
  // ==========================================================================
  function openDetailDrawer(eventId) {
    state.activeEventId = eventId;
    const event = timelineData.find(e => e.id === eventId);
    if (!event) return;

    // Set colors
    const phaseColors = {
      phase1: "rgba(255, 122, 0, 0.2)",
      phase2: "rgba(0, 229, 255, 0.2)",
      phase3: "rgba(255, 184, 0, 0.2)",
      phase4: "rgba(255, 77, 77, 0.2)",
      phase5: "rgba(6, 214, 160, 0.2)"
    };
    
    const phaseTxt = {
      phase1: "var(--accent-orange)",
      phase2: "var(--accent-cyan)",
      phase3: "var(--accent-gold)",
      phase4: "var(--accent-red)",
      phase5: "var(--accent-green)"
    };

    detailDrawer.innerHTML = `
      <button class="drawer-close" id="drawer-close-inner">&times;</button>
      
      <div class="drawer-header">
        <span class="badge" style="background: ${phaseColors[event.phase]}; color: ${phaseTxt[event.phase]}; border: 1px solid ${phaseTxt[event.phase]}55;">
          ${event.phaseName}
        </span>
        <h3 style="font-size: 1.4rem; color: var(--accent-gold); margin-top: 8px;">No. ${event.id} 사건 정보</h3>
        <p style="font-size: 0.9rem; color: var(--text-secondary); margin-top: 4px;">📅 ${event.time}</p>
        <p style="font-size: 0.85rem; color: var(--text-muted); margin-top: 2px;">📍 장소: ${event.location}</p>
      </div>

      <div class="drawer-body">
        <div>
          <h4 class="drawer-section-title">📋 사건 총평 요약</h4>
          <div class="drawer-desc">
            ${event.summary}
          </div>
        </div>

        <div>
          <h4 class="drawer-section-title">📄 공소장 및 보도 원문 기록</h4>
          <div style="font-size: 0.9rem; line-height: 1.55; color: var(--text-secondary); background: rgba(0,0,0,0.15); padding: 14px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.02); font-style: italic;">
            "${event.raw}"
          </div>
        </div>

        <div>
          <h4 class="drawer-section-title">🏛️ 연루된 주체별 세부 행위</h4>
          <div class="drawer-actors-list">
            ${Object.entries(event.details).map(([actorKey, actionText]) => {
              const meta = actorsMetadata[actorKey];
              return `
                <div class="drawer-actor-item" style="border-left: 3px solid ${meta.color}; background: rgba(255,255,255,0.015); padding: 12px; border-radius: 6px;">
                  <div style="font-weight: 700; color: ${meta.color}; font-size: 0.85rem; display: flex; align-items: center; gap: 6px; margin-bottom: 4px;">
                    <span>${meta.icon}</span>
                    <span>${meta.name} [${meta.lead}]</span>
                  </div>
                  <p style="font-size: 0.85rem; color: var(--text-primary); line-height: 1.5;">${actionText}</p>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </div>
    `;

    // Slide open drawer
    detailDrawer.classList.add("open");

    // Close buttons binding inside drawer
    document.getElementById("drawer-close-inner").addEventListener("click", () => {
      detailDrawer.classList.remove("open");
      document.querySelectorAll(".event-node").forEach(n => n.classList.remove("active"));
      state.activeEventId = null;
    });
  }

  // Kickstart Dashboard
  init();
});
