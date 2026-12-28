  function rayClear(x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    if (L < 1e-6) return true;
    var ux = dx / L, uy = dy / L;
    for (var q = 4; q < L; q += 4) {
      var cc = Math.floor((x0 + ux * q) / T), rr = Math.floor((y0 + uy * q) / T);
      if (isSolid(cc, rr)) return false;
    }
    return true;
  }
