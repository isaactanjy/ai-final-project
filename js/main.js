const defaultMapCamera = {
  center: [-75.16362, 40],
  zoom: 10.5,
  bearing: 0,
  pitch: 0,
};

const map = new mapboxgl.Map({
  accessToken: 'pk.eyJ1IjoieWp0aSIsImEiOiJjbXR1amNmYm0wbDYxMndvaXN4eTJvMDRkIn0.bNNFtykpp1aHpvlsFUJ3YA',
  container: 'map',
  style: 'mapbox://styles/yjti/cmvfktv2g00jl01s81f3df35r',
  ...defaultMapCamera,
});

const pointColors = {
  missing: '#818181',
  none: '#2ca25f',
  some: '#fdae61',
  high: '#d73027',
};

function getPointColor(percent) {
  if (percent === null || percent === undefined) return pointColors.missing;
  if (Number(percent) === 0) return pointColors.none;
  return Number(percent) < 66.6 ? pointColors.some : pointColors.high;
}

function formatPercentage(value) {
  return Number(value).toFixed(1).replace(/\.0$/, '');
}

async function loadSignalizedResults() {
  const response = await fetch('data/SignalizedResults.geojson');
  if (!response.ok) {
    throw new Error(`GeoJSON request failed with status ${response.status}`);
  }
  const results = await response.json();
  const filterOptions = document.getElementById('percentage-filters');

  map.addSource('signalized-results', {
    type: 'geojson',
    data: results,
  });

  map.addLayer({
    id: 'signalized-results-points',
    type: 'circle',
    source: 'signalized-results',
    paint: {
      'circle-radius': 6,
      'circle-color': [
        'case',
        ['==', ['get', 'pct_deteriorated'], null],
        pointColors.missing,
        ['==', ['get', 'pct_deteriorated'], 0],
        pointColors.none,
        ['<', ['get', 'pct_deteriorated'], 66.6],
        pointColors.some,
        pointColors.high,
      ],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 1,
    },
  });

  const percentages = Array.from(new Set(
    results.features.map((feature) => feature.properties.pct_deteriorated),
  )).sort((a, b) => {
    if (a === null) return 1;
    if (b === null) return -1;
    return a - b;
  });

  filterOptions.textContent = '';
  for (const percent of percentages) {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    const color = document.createElement('span');
    const text = document.createElement('span');

    label.className = 'filter-option';
    checkbox.type = 'checkbox';
    checkbox.checked = true;
    checkbox.dataset.percentage = percent === null ? 'null' : String(percent);
    color.className = 'filter-color';
    color.setAttribute('aria-hidden', 'true');
    color.style.backgroundColor = getPointColor(percent);
    text.textContent = percent === null ? 'No data' : `${formatPercentage(percent)}%`;

    label.appendChild(checkbox);
    label.appendChild(color);
    label.appendChild(text);
    filterOptions.appendChild(label);
  }

  function applyPercentageFilter() {
    const selected = Array.from(
      filterOptions.querySelectorAll('input:checked'),
      (checkbox) => checkbox.dataset.percentage === 'null'
        ? null
        : Number(checkbox.dataset.percentage),
    );

    if (selected.length === percentages.length) {
      map.setFilter('signalized-results-points', null);
    } else if (selected.length === 0) {
      map.setFilter('signalized-results-points', [
        '==',
        ['get', 'pct_deteriorated'],
        '__none_selected__',
      ]);
    } else {
      map.setFilter('signalized-results-points', [
        'any',
        ...selected.map((percent) => ['==', ['get', 'pct_deteriorated'], percent]),
      ]);
    }
  }

  filterOptions.addEventListener('change', applyPercentageFilter);
  document.getElementById('select-all-filters').addEventListener('click', () => {
    filterOptions.querySelectorAll('input').forEach((checkbox) => {
      checkbox.checked = true;
    });
    applyPercentageFilter();
  });
  document.getElementById('clear-filters').addEventListener('click', () => {
    filterOptions.querySelectorAll('input').forEach((checkbox) => {
      checkbox.checked = false;
    });
    applyPercentageFilter();
  });

  map.on('click', 'signalized-results-points', (event) => {
    const feature = event.features && event.features[0];
    if (!feature) return;

    map.flyTo({
      center: event.lngLat,
      zoom: Math.max(map.getZoom(), 14),
      duration: 1400,
      essential: true,
    });

    const properties = feature.properties || {};
    const percent = properties.pct_deteriorated;
    const percentText = percent === null || percent === undefined
      ? 'N/A'
      : `${formatPercentage(percent)}%`;
    const crosswalkCount = properties.n_crosswalks === null || properties.n_crosswalks === undefined
      ? 'N/A'
      : properties.n_crosswalks;
    const content = document.createElement('div');
    const percentLine = document.createElement('p');
    const crosswalkLine = document.createElement('p');

    percentLine.textContent = `Percent deteriorated: ${percentText}`;
    crosswalkLine.textContent = `Number of detected crosswalks: ${crosswalkCount}`;
    content.appendChild(percentLine);
    content.appendChild(crosswalkLine);

    new mapboxgl.Popup()
      .setLngLat(event.lngLat)
      .setDOMContent(content)
      .addTo(map);
  });

  map.on('mouseenter', 'signalized-results-points', () => {
    map.getCanvas().style.cursor = 'pointer';
  });

  map.on('mouseleave', 'signalized-results-points', () => {
    map.getCanvas().style.cursor = '';
  });
}

document.getElementById('return-home').addEventListener('click', () => {
  map.flyTo({
    ...defaultMapCamera,
    duration: 1400,
    essential: true,
  });
});

map.on('load', () => {
  loadSignalizedResults().catch((error) => {
    console.error('Failed to load signalized results:', error);
    document.getElementById('percentage-filters').textContent =
      'Could not load the signalized results.';
  });
});

