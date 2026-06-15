// ==================== SEARCH WEB WORKER ====================
// Offloads Bible search to a background thread to keep UI responsive

let workerBibleData = [];

self.onmessage = function(e) {
    const { type, payload } = e.data;

    if (type === 'load-data') {
        // Receive bible data chunks from main thread
        if (payload.reset) workerBibleData = [];
        workerBibleData = workerBibleData.concat(payload.data);
        self.postMessage({ type: 'data-loaded', count: workerBibleData.length });
        return;
    }

    if (type === 'search') {
        const { query, exactMatch, selectedBook, selectedVersion, defaultVersion, maxResults } = payload;
        const results = performSearch(query, exactMatch, selectedBook, selectedVersion, defaultVersion, maxResults || 500);
        self.postMessage({ type: 'search-results', results });
        return;
    }
};

function performSearch(query, exactMatch, selectedBook, selectedVersion, defaultVersion, MAX_RESULTS) {
    const queryLower = query.toLowerCase().trim();
    const searchTerms = queryLower.split(/\s+/).filter(t => t.length >= 1);
    const results = [];

    for (let i = 0; i < workerBibleData.length; i++) {
        const verse = workerBibleData[i];

        if (selectedBook && verse.book !== selectedBook) continue;
        if (selectedVersion && (verse.version || defaultVersion) !== selectedVersion) continue;

        const textLower = verse.text.toLowerCase();
        let score = 0;
        let matches = false;

        if (exactMatch) {
            if (textLower.includes(queryLower)) {
                matches = true;
                score = 100;
            }
        } else {
            if (textLower.includes(queryLower)) {
                matches = true;
                score = 200;
            } else {
                let matchedTerms = 0;
                for (let t = 0; t < searchTerms.length; t++) {
                    if (textLower.includes(searchTerms[t])) matchedTerms++;
                }
                if (matchedTerms > 0) {
                    matches = true;
                    score = (matchedTerms / searchTerms.length) * 100;
                }
            }
        }

        if (matches) {
            results.push({
                book: verse.book,
                chapter: verse.chapter,
                verse: verse.verse,
                version: verse.version,
                text: verse.text,
                score
            });
            if (results.length >= MAX_RESULTS) break;
        }
    }

    results.sort((a, b) => b.score - a.score);
    return results;
}
