// --- Harita Ayarları ---
const map = L.map('map').setView([39.0, 35.5], 6);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '© OpenStreetMap'
}).addTo(map);

// --- Değişkenler ---
let graphData = null;
let selectedNodes = [];
// Rota katmanı (gerçek yol üzerinden çizilecek)
let routeLayer = null;
// Add-node mode
let addMode = false;
// Son rota mesafesi (metre) - ETA hesaplamak için
let currentRouteDistance = null;
// map of user-added markers so we can remove them
let userMarkers = {};

// --- Veriyi Çek ---
fetch('graph-data.json')
    .then(res => res.json())
    .then(data => {
        graphData = data;
        // When data arrives, load markers
        loadMarkers();

        // Sidebar add-node button
        const sidebarAddBtn = document.getElementById('add-node-sidebar-btn');
        if (sidebarAddBtn) {
            sidebarAddBtn.addEventListener('click', () => {
                addMode = !addMode;
                sidebarAddBtn.innerText = addMode ? 'Cancel' : 'Add Node';
            });
        }

        // Speed input listener (eta güncelleme)
        const speedEl = document.getElementById('speed-input');
        if (speedEl) {
            speedEl.addEventListener('input', () => {
                updateETA();
            });
        }

        // alternatives UI removed
    })
    .catch(err => console.error("Data load failed:", err));

// Hayalet yollar kaldırıldı; gerçek yol rotalama OSRM kullanılarak hesaplanır.

// --- Markerları Ekle ---
function loadMarkers() {
    graphData.nodes.forEach(city => {
        // Markerları yolların üstünde görünsün diye z-index ayarı yüksek (1000)
        L.marker(graphData.coordinates[city], {zIndexOffset: 1000})
            .addTo(map)
            .bindPopup(`<b>${city}</b>`)
            .on('click', () => onCityClick(city));
    });

    // Kullanıcı tarafından eklenmiş (localStorage) noktaları yükle ve marker ekle
    const userNodes = loadUserNodes();
    Object.keys(userNodes).forEach(name => {
        const coords = userNodes[name];
        const m = L.marker(coords, {zIndexOffset: 1000})
            .addTo(map)
            .bindPopup(`<b>${name}</b>`)
            .on('click', () => onUserNodeClick(name));
        userMarkers[name] = m;
    });
    // render list in sidebar
    renderUserNodesList();
}

// Harita üzerine tıklama: addMode açıksa tıklanan koordinata hedef ekle
map.on('click', function(e) {
    // If addMode is on, add a named user node where user clicks
    if (addMode) {
        const name = prompt('Enter new node name:');
        if (!name) {
            alert('No name entered. Cancelled.');
            return;
        }

        // uniqueness
        const userNodes = loadUserNodes();
        if (userNodes[name] || (graphData.coordinates && graphData.coordinates[name])) {
            alert('Name already in use. Choose another.');
            return;
        }

        const coords = [e.latlng.lat, e.latlng.lng];
        saveUserNode(name, coords);

        // turn off addMode
        addMode = false;
        const sidebarAddBtn = document.getElementById('add-node-sidebar-btn');
        if (sidebarAddBtn) sidebarAddBtn.innerText = 'Add Node';
        return;
    }
});

// Gerçek yol rotası: başlangıç şehir adı ve hedef koordinat
function calculateRouteToLatLng(start, latlng) {
    const startCoords = getCoords(start);
    const endLat = latlng.lat;
    const endLng = latlng.lng;

    const url = `https://router.project-osrm.org/route/v1/driving/${startCoords[1]},${startCoords[0]};${endLng},${endLat}?overview=full&geometries=geojson&steps=true`;

    fetch(url)
        .then(res => res.json())
        .then(data => {
            if (!data.routes || data.routes.length === 0) {
                alert('Route not found.');
                resetApp();
                return;
            }

            const route = data.routes[0];
            const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);

            if (routeLayer) map.removeLayer(routeLayer);

            routeLayer = L.polyline(coords, {
                color: '#e74c3c',
                weight: 8,
                opacity: 1.0,
                lineCap: 'round'
            }).addTo(map);

            // alternatives removed; only primary route is shown

            map.fitBounds(routeLayer.getBounds(), {padding: [50, 50]});

            const hours = (route.duration / 3600).toFixed(2);
            document.getElementById('result-panel').classList.remove('hidden');
            document.getElementById('time-display').innerText = hours + ' hr';

            // Save distance and update ETA
            currentRouteDistance = route.distance; // metres
            updateETA();
        })
        .catch(err => {
            console.error('Route calculation failed:', err);
            alert('Error calculating route.');
            resetApp();
        });
}

// --- Tıklama Yönetimi (GÜNCELLENMİŞ HALİ) ---
function onCityClick(city) {
    if (selectedNodes.length >= 2) return;

    selectedNodes.push(city);
    updateUI();

    if (selectedNodes.length === 2) {
        const a = selectedNodes[0];
        const b = selectedNodes[1];
        const isGraphA = graphData.nodes.includes(a) && graphData.nodes.includes(b);

        if (isGraphA) {
            // 1. Rota Hesapla (Dijkstra/A*)
            const algo = document.querySelector('input[name="algo"]:checked')?.value || 'dijkstra';
            let result = (algo === 'astar') ? calculateAStar(graphData, a, b) : calculateDijkstra(graphData, a, b);

            if (!result || result.path.length === 0) {
                alert('Rota bulunamadı.');
                return;
            }

            // 2. Koordinatları OSRM Formatına (Boylam,Enlem) Çevir
            // Burası çok kritik. Hatalı veri varsa filtreliyoruz.
            const waypoints = result.path.map(nodeName => {
                const coords = graphData.coordinates[nodeName];
                if (!coords) {
                    console.error("HATA: Bu şehrin koordinatı yok ->", nodeName);
                    return null;
                }
                // OSRM [Boylam, Enlem] ister. Leaflet [Enlem, Boylam] tutar.
                // coords[1] = Boylam (Longitude), coords[0] = Enlem (Latitude)
                return `${coords[1]},${coords[0]}`; 
            }).filter(w => w !== null).join(';');

            // 3. URL Oluştur
            const url = `https://router.project-osrm.org/route/v1/driving/${waypoints}?overview=full&geometries=geojson`;

           
            console.log("URLE BAK:", url); 

            fetch(url)
                .then(res => {
                    if (res.status === 404) throw new Error("404 Hatası: URL Yanlış Oluşturuldu!");
                    if (!res.ok) throw new Error("API Hatası: " + res.status);
                    return res.json();
                })
                .then(data => {
                    if (!data.routes || data.routes.length === 0) throw new Error("Rota verisi boş döndü");

                    // Başarılı: Kıvrımlı Yol Çiz
                    if (routeLayer) map.removeLayer(routeLayer);
                    
                    const coords = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
                    routeLayer = L.polyline(coords, { color: '#e74c3c', weight: 6 }).addTo(map);
                    map.fitBounds(routeLayer.getBounds(), {padding: [50,50]});

                    document.getElementById('result-panel').classList.remove('hidden');
                    document.getElementById('time-display').innerText = result.distance + ' hr'; 
                    currentRouteDistance = data.routes[0].distance;
                    updateETA();
                })
                .catch(err => {
                    console.error("KRİTİK HATA:", err);
                    alert("Yol çizilemedi, Console'daki URL'i kontrol et!");
                    
                    // Hata olursa yine düz çizgi çizer (Yedek Plan)
                    const fallbackCoords = result.path.map(n => graphData.coordinates[n]);
                    if (routeLayer) map.removeLayer(routeLayer);
                    routeLayer = L.polyline(fallbackCoords, { color: 'blue', weight: 4, dashArray: '10, 10' }).addTo(map);
                });
            return;
        }
        
        // Graf dışı (Manuel seçim)
        calculateRoute(selectedNodes[0], selectedNodes[1]);
    }
}

// --- Arayüz Güncelleme ---
function updateUI() {
    const startEl = document.getElementById('start-display');
    const endEl = document.getElementById('end-display');
    if (selectedNodes.length > 0) {
        startEl.innerText = selectedNodes[0];
        startEl.style.color = "#0984e3";
    } else {
        startEl.innerText = "Start Not Selected";
        startEl.style.color = "#555";
    }

    if (selectedNodes.length > 1) {
        endEl.innerText = selectedNodes[1];
        endEl.style.color = "#d63031";
    } else {
        endEl.innerText = "Destination Not Selected";
        endEl.style.color = "#555";
    }

    // Straight-line distance between selected start and end (haversine)
    const stopsEl = document.getElementById('stops-display');
    if (stopsEl) {
        if (selectedNodes.length > 1) {
            const aCoords = getCoords(selectedNodes[0]);
            const bCoords = getCoords(selectedNodes[1]);
            if (aCoords && bCoords) {
                const dkm = haversine(aCoords[0], aCoords[1], bCoords[0], bCoords[1]);
                stopsEl.innerText = dkm.toFixed(1) + ' km';
            } else {
                stopsEl.innerText = '0 km';
            }
        } else {
            stopsEl.innerText = '0 km';
        }
    }
}

// Haversine formülü: iki lat/lng arasındaki büyük daire mesafesini km olarak döndürür
function haversine(lat1, lon1, lat2, lon2) {
    const toRad = x => x * Math.PI / 180;
    const R = 6371; // km
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

// --- Rota Hesaplama ---
function calculateRoute(start, end) {
    // Gerçek yol rotası için OSRM public API'sine sorgu yapıyoruz
    const startCoords = getCoords(start);
    const endCoords = getCoords(end);

    const url = `https://router.project-osrm.org/route/v1/driving/${startCoords[1]},${startCoords[0]};${endCoords[1]},${endCoords[0]}?overview=full&geometries=geojson&steps=true`;

    fetch(url)
        .then(res => res.json())
        .then(data => {
            if (!data.routes || data.routes.length === 0) {
                alert('Route not found.');
                resetApp();
                return;
            }

            const route = data.routes[0];
            const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);

            if (routeLayer) map.removeLayer(routeLayer);

            routeLayer = L.polyline(coords, {
                color: '#e74c3c',
                weight: 8,
                opacity: 1.0,
                lineCap: 'round'
            }).addTo(map);

            // alternatives removed; only primary route is shown

            // Duration (seconds -> hours)
            const hours = (route.duration / 3600).toFixed(2);
            document.getElementById('result-panel').classList.remove('hidden');
            document.getElementById('time-display').innerText = hours + ' hr';

            currentRouteDistance = route.distance;
            updateETA();
        })
        .catch(err => {
            console.error('Route calculation failed:', err);
            alert('Error calculating route.');
            resetApp();
        });
}

// --- Adım Adım Liste ---
function fillInstructionsFromOSRM(route) {
    // Bu fonksiyon artık kullanılmıyor çünkü adım adım yerine ETA gösteriliyor.
}

// ETA hesaplama: kullanıcı seçtiği hız (km/h) ile mesafeden tahmini dakika hesapla
function updateETA() {
    if (!currentRouteDistance) {
        const etaEl = document.getElementById('eta-display');
        if (etaEl) etaEl.innerText = '0 min';
        return;
    }

    const speedEl = document.getElementById('speed-input');
    const speed = speedEl ? Number(speedEl.value) : 60;
    if (!speed || speed <= 0) return;

    const km = currentRouteDistance / 1000;
    const hours = km / speed;
    const minutes = Math.round(hours * 60);

    const etaEl = document.getElementById('eta-display');
    if (etaEl) etaEl.innerText = minutes + ' min';
}

// Alternatif rota bilgilerini güncelle
// alternative route UI removed

// --- Reset ---
function resetApp() {
    selectedNodes = [];
    if (routeLayer) map.removeLayer(routeLayer);

    document.getElementById('result-panel').classList.add('hidden');
    const etaEl = document.getElementById('eta-display');
    if (etaEl) etaEl.innerText = '0 min';
    document.getElementById('time-display').innerText = '0 hr';
    document.getElementById('stops-display').innerText = '0 km';
    // alternatives removed — nothing to clear
    currentRouteDistance = null;

    updateUI();
    map.setView([39.0, 35.5], 6);
    map.closePopup();
}

// Return coords [lat, lng] for a name from graphData or userNodes
function getCoords(name) {
    if (!name) return null;
    if (graphData && graphData.coordinates && graphData.coordinates[name]) return graphData.coordinates[name];
    const userNodes = loadUserNodes();
    if (userNodes && userNodes[name]) return userNodes[name];
    // If not found in graphData, also check user-saved nodes
    return null;
}

// LocalStorage yardımcıları: kullanıcı tarafından eklenen noktaları kaydet/yükle
function loadUserNodes() {
    try {
        const raw = localStorage.getItem('userNodes');
        if (!raw) return {};
        return JSON.parse(raw);
    } catch (e) {
        console.error('userNodes yüklenemedi:', e);
        return {};
    }
}

function saveUserNode(name, coords) {
    const nodes = loadUserNodes();
    nodes[name] = coords;
    try {
        localStorage.setItem('userNodes', JSON.stringify(nodes));
    } catch (e) {
        console.error('userNodes kaydedilemedi:', e);
    }
    // create marker and track it
    try {
        if (userMarkers[name]) {
            try { map.removeLayer(userMarkers[name]); } catch(e){}
        }
        const m = L.marker(coords, {zIndexOffset: 1000})
            .addTo(map)
            .bindPopup(`<b>${name}</b>`)
            .on('click', () => onUserNodeClick(name));
        userMarkers[name] = m;
    } catch (e) {
        console.error('Failed to create marker for user node:', e);
    }
    renderUserNodesList();
}

// Render the saved user nodes list in the sidebar with delete buttons
function renderUserNodesList() {
    const listEl = document.getElementById('user-nodes-list');
    if (!listEl) return;
    const nodes = loadUserNodes();
    listEl.innerHTML = '';
    Object.keys(nodes).forEach(name => {
        const row = document.createElement('div');
        row.className = 'user-node-row';
        const label = document.createElement('span');
        label.innerText = name;
        label.style.marginRight = '8px';
        const del = document.createElement('button');
        del.className = 'small-btn';
        del.innerText = 'Delete';
        del.addEventListener('click', () => deleteUserNode(name));
        row.appendChild(label);
        row.appendChild(del);
        listEl.appendChild(row);
    });
}

function deleteUserNode(name) {
    const nodes = loadUserNodes();
    if (!nodes[name]) return;
    delete nodes[name];
    try {
        localStorage.setItem('userNodes', JSON.stringify(nodes));
    } catch (e) {
        console.error('userNodes kaydedilemedi:', e);
    }
    // remove marker from map
    if (userMarkers[name]) {
        try { map.removeLayer(userMarkers[name]); } catch(e){}
        delete userMarkers[name];
    }
    // if currently selected, remove from selectedNodes
    const idx = selectedNodes.indexOf(name);
    if (idx !== -1) {
        selectedNodes.splice(idx, 1);
        updateUI();
    }
    renderUserNodesList();
}

function onUserNodeClick(name) {
    // behave like clicking a city marker
    onCityClick(name);
}