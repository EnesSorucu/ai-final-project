function calculateDijkstra(graphData, startPoint, endPoint) {
    var nodeList = graphData.nodes;
    var edgeList = graphData.edges;
    
    var myDistances = {};
    var previousNode = {}; 
    var nodesQueue = [];

    // her nodeyi sonsuz yap
    for (var i = 0; i < nodeList.length; i++) {
        var nodeName = nodeList[i];
        myDistances[nodeName] = 999999999; 
        previousNode[nodeName] = null;
        nodesQueue.push(nodeName);
    }

    myDistances[startPoint] = 0;

    while (nodesQueue.length > 0) {
        var minVal = 999999999;
        var selectedIndex = -1;

        // en küçük mesafeyi bul
        for (var j = 0; j < nodesQueue.length; j++) {
            var checkNode = nodesQueue[j];
            var currentDist = myDistances[checkNode];
            
            if (currentDist < minVal) {
                minVal = currentDist;
                selectedIndex = j;
            }
        }

        // eğer bir şey bulunamadıysa çık
        if (selectedIndex == -1) {
            break;
        }

        // işlenen elemanı çıkar
        var curr = nodesQueue[selectedIndex];
        nodesQueue.splice(selectedIndex, 1);

        // hedefe geldik mi?
        if (curr == endPoint) {
            break; 
        }

        if (myDistances[curr] == 999999999) {
            break;
        }

        // komşularına bak
        var myNeighbors = edgeList[curr];
        
        if (myNeighbors != undefined) {
            for (var k = 0; k < myNeighbors.length; k++) {
                var neighborObj = myNeighbors[k];
                var nextNode = neighborObj.node;
                var distWeight = neighborObj.weight;

                var calcDist = myDistances[curr] + distWeight;

                // daha kısa yol varsa güncelle
                if (calcDist < myDistances[nextNode]) {
                    myDistances[nextNode] = calcDist;
                    previousNode[nextNode] = curr;
                }
            }
        }
    }

    var finalPath = [];
    var tempCurr = endPoint;
    var safetyCounter = 0; // sayaç

    // eğer mesafe hala çok büyükse ulaşamamışızdır
    if (myDistances[endPoint] >= 999999990) {
        return { path: [], distance: 999999999 };
    }

    while (true) {
        finalPath.push(tempCurr);
        
        var prev = previousNode[tempCurr];
        
        // eğer null ise başlangıca gelmişizdir
        if (prev == null || prev == undefined) {
            break;
        }
        
        tempCurr = prev;
        
        safetyCounter = safetyCounter + 1;
        if (safetyCounter > 10000) {
            break;
        }
    }
    
    // diziyi düzelt
    finalPath.reverse();

    var resultObj = {
        path: finalPath,
        distance: myDistances[endPoint]
    };

    return resultObj;
}

function calculateAStar(mapData, startNode, targetNode) {
    var allNodes = mapData.nodes;
    var allEdges = mapData.edges;
    var coords = mapData.coordinates;

    function getDistance(p1, p2) {
        if (coords[p1] == undefined) {
            return 0;
        }
        if (coords[p2] == undefined) {
            return 0;
        }
        
        var lat1 = coords[p1][0];
        var lon1 = coords[p1][1];
        var lat2 = coords[p2][0];
        var lon2 = coords[p2][1];

        var rad = Math.PI / 180; 
        var part1 = Math.cos;
        
        var a = 0.5 - part1((lat2 - lat1) * rad)/2 
                + part1(lat1 * rad) * part1(lat2 * rad) * (1 - part1((lon2 - lon1) * rad))/2;

        return 12742 * Math.asin(Math.sqrt(a)); 
    }

    var gScore = {}; 
    var fScore = {}; 
    var cameFrom = {};
    var openSetList = [];

    // her nodeyi sonsuz yap
    for(var i=0; i<allNodes.length; i++){
        var n = allNodes[i];
        gScore[n] = 999999999;
        fScore[n] = 999999999;
    }

    gScore[startNode] = 0;
    fScore[startNode] = getDistance(startNode, targetNode);
    
    openSetList.push(startNode);

    // ana döngü
    while (openSetList.length > 0) {
        
        // listeyi puana göre sırala
        openSetList.sort(function(itemA, itemB) {
            var valA = fScore[itemA];
            var valB = fScore[itemB];
            if (valA < valB){
                return -1;
            } 
            if (valA > valB){
                return 1;
            }
            return 0;
        });

        // ilk elemanı al
        var current = openSetList[0];
        openSetList.shift();

        // hedefe geldiysek yolu oluştur
        if (current == targetNode) {
            var pathArr = [];
            var temp = current;
            while (temp) {
                pathArr.unshift(temp); 
                temp = cameFrom[temp];
            }
            return { path: pathArr, distance: gScore[targetNode] };
        }

        var neighborList = allEdges[current];

        if (neighborList != null && neighborList.length > 0) {
            for (var m = 0; m < neighborList.length; m++) {
                var nbData = neighborList[m];
                
                var targetNodeName = nbData.node;
                var weightVal = nbData.weight;

                // g değerlerini hesapla
                var possibleG = gScore[current] + weightVal;
                var currentG = gScore[targetNodeName];

                // eğer yeni yol daha kısaysa işlem yap
                if (possibleG < currentG) {
                    
                    // puan güncellemeleri
                    cameFrom[targetNodeName] = current;
                    gScore[targetNodeName] = possibleG;
                    
                    var heuristicVal = getDistance(targetNodeName, targetNode);
                    fScore[targetNodeName] = possibleG + heuristicVal;

                    // listede var mı kontrolü 
                    var alreadyInList = false;
                    for(var q = 0; q < openSetList.length; q++) {
                        var item = openSetList[q];
                        if (item == targetNodeName) {
                            alreadyInList = true;
                        }
                    }

                    // yoksa ekle
                    if (alreadyInList == false) {
                        openSetList.push(targetNodeName);
                    }
                }
            }
        }
    }

    // hata durumu
    return { 
        path: [], distance: 999999999 };
}