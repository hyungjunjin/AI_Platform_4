window.createCampusMap = function createCampusMap(canvas, robot, marker) {
  const context = canvas.getContext("2d");
  const width = 720;
  const height = 460;
  const path = [[116, 321], [205, 321], [205, 255], [315, 255], [315, 205], [491, 205], [491, 151], [604, 151]];
  const locations = {
    home: [604, 151],
    camera: [572, 204],
    office: [578, 340],
    playground: [354, 362],
  };
  const segments = path.slice(1).map(([x, y], index) => Math.hypot(x - path[index][0], y - path[index][1]));
  const distance = segments.reduce((total, segment) => total + segment, 0);

  function rounded(x, y, w, h, radius, fill, outline) {
    context.beginPath();
    context.roundRect(x, y, w, h, radius);
    context.fillStyle = fill;
    context.fill();
    if (outline) {
      context.strokeStyle = outline;
      context.lineWidth = 1.5;
      context.stroke();
    }
  }

  function label(value, x, y, size = 14, color = "#39584a", align = "center") {
    context.font = "750 " + size + "px 'Malgun Gothic', sans-serif";
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function line(points, color, thickness, dashes = []) {
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = color;
    context.lineWidth = thickness;
    context.setLineDash(dashes);
    context.stroke();
    context.setLineDash([]);
  }

  function dot(x, y, radius, color) {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
  }

  function building(x, y, w, h, name, note, selected = false) {
    rounded(x + 3, y + 5, w, h, 9, "#adbcab80");
    rounded(x, y, w, h, 9, selected ? "#d5e8d4" : "#f1f4e9", selected ? "#a0bda7" : "#d3dfce");
    rounded(x + 8, y + 8, w - 16, h - 16, 5, selected ? "#dcebdd" : "#f8f9f0", "#dae6d6");
    label(name, x + w / 2, y + h / 2 + 3, 18);
    if (note) label(note, x + w / 2, y + h / 2 + 23, 12, "#526b5e");
  }

  function position(element, [x, y]) {
    element.style.left = (x / width * 100).toFixed(3) + "%";
    element.style.top = (y / height * 100).toFixed(3) + "%";
  }

  function draw({ delivery, pin, tone }) {
    context.fillStyle = "#e7eee0";
    context.fillRect(0, 0, width, height);
    for (let x = 16; x < width; x += 22) {
      for (let y = 16; y < height; y += 22) dot(x, y, 1, "#d0dece");
    }

    rounded(36, 40, 648, 368, 22, "#e0eadb", "#cbdac8");
    line([[12, 272], [199, 272], [250, 253], [308, 253], [308, 205], [710, 205]], "#cdd9ca", 49);
    line([[12, 272], [199, 272], [250, 253], [308, 253], [308, 205], [710, 205]], "#f7f7ec", 45);
    line([[208, 270], [208, 425]], "#f7f7ec", 35);
    line([[486, 208], [486, 409]], "#f7f7ec", 35);
    line([[15, 272], [198, 272], [250, 253], [308, 253], [308, 205], [705, 205]], "#d9dfd1", 2, [7, 10]);

    building(94, 74, 155, 89, "101동", "입주동");
    building(290, 65, 144, 88, "102동", "입주동");
    building(492, 58, 150, 94, "103동", "502호", true);
    building(44, 303, 127, 75, "단지 상가", "로봇 적재 구역", delivery);
    building(528, 299, 137, 76, "관리사무소", "관제 · 행정", pin === "office");
    rounded(267, 294, 177, 96, 35, "#d1e5cb", "#c1d8bb");
    line([[288, 342], [323, 318], [405, 318], [425, 333]], "#ecf2db", 13);
    label("단지 놀이터", 346, 373, 15);
    label("공용 산책로", 373, 303, 12);
    if (pin === "camera") label("공용 복도 · CAM-03", 567, 185, 14);
    for (const [x, y] of [[63, 80], [66, 112], [267, 72], [267, 104], [455, 84], [454, 111], [661, 122], [64, 223], [91, 228], [667, 263], [652, 281], [436, 372], [282, 401], [312, 401], [443, 294]]) {
      dot(x + 2, y + 3, 10, "#899e8a50");
      dot(x, y, 9, "#a4c39f");
      dot(x - 2, y - 2, 5, "#b7d1ac");
    }

    if (delivery) {
      line(path, "#fffefa", 13);
      line(path, "#419471", 7, [9, 8]);
      for (const point of [[205, 255], [491, 205], [604, 151]]) {
        dot(...point, 9, "#fffefa");
        dot(...point, 5, "#3a8a68");
      }
      label("공동현관", 204, 235, 14);
      label("승강기", 496, 186, 14);
    }
    label("N", 668, 69, 15);
    line([[668, 78], [668, 97]], "#739080", 2);
    line([[661, 86], [668, 78], [675, 86]], "#739080", 2);
    label(delivery ? "배송 예정 경로" : "단지 주요 시설", 32, 431, 14, "#50695c", "left");
    label("안심 단지 · 가상 지도", 688, 431, 13, "#50695c", "right");

    robot.hidden = !delivery;
    marker.hidden = !pin;
    if (pin) position(marker, locations[pin]);
    robot.dataset.tone = tone || "";
    marker.dataset.tone = tone || "";
  }

  function move(progress) {
    let remaining = Math.max(0, Math.min(1, progress)) * distance;
    for (const [index, segment] of segments.entries()) {
      if (remaining <= segment || index === segments.length - 1) {
        const [x, y] = path[index];
        const [endX, endY] = path[index + 1];
        const fraction = Math.min(1, remaining / segment);
        position(robot, [x + (endX - x) * fraction, y + (endY - y) * fraction]);
        return;
      }
      remaining -= segment;
    }
  }

  return { draw, move };
};
