<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Рыболовный советник</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
  <link rel="stylesheet" href="style.css">
</head>
<body>
<div id="app">
  <aside id="panel">
    <h1>🎣 Рыболовный советник</h1>

    <div class="row">
      <input id="search" type="text" placeholder="Поиск: озеро, водохранилище, река…">
      <button id="searchBtn">Найти</button>
    </div>
    <div id="searchResults" class="search-results"></div>

    <div id="status" class="status">Нажмите на карте точку на воде или кнопку «Я здесь».</div>

    <label class="lbl">Вид рыбы</label>
    <div id="species" class="chips"></div>

    <label class="lbl" for="hour">Время рыбалки: <span id="hourLabel">сейчас</span></label>
    <input id="hour" type="range" min="0" max="47" value="0">

    <div class="grid2">
      <label>Макс. глубина, м
        <input id="maxDepth" type="text" inputmode="decimal" placeholder="если знаете">
      </label>
      <label>Температура воды, °C
        <input id="waterTemp" type="text" inputmode="decimal" placeholder="если измерили">
      </label>
    </div>

    <div class="buttons">
      <button id="analyzeBtn" class="primary">Анализ</button>
      <button id="locateBtn">Я здесь</button>
      <label class="filebtn">Глубины CSV<input id="csv" type="file" accept=".csv,.txt,text/plain,text/csv"></label>
    </div>
    <div id="csvInfo" class="small"></div>
    <div id="progress" class="progress hidden"><div></div></div>

    <div id="result"></div>
  </aside>
  <main id="map"></main>
</div>

<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="app.js"></script>
</body>
</html>
