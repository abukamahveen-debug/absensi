(function () {
  'use strict';
  var C = window.CONFIG, $ = function (s, r) { return (r || document).querySelector(s); };
  var sb = null;
  var S = { tab: 'tukang', tukang: [], proyek: [], usaha: { nama_usaha: 'PT. Ecolum Pandu Aluvia', alamat_usaha: '' }, f: null, g: null, rk: null, slipCache: [] };
  var TABS = [['tukang', 'Data Tukang'], ['proyek', 'Data Proyek'], ['absensi', 'Absensi'], ['lembur', 'Lembur'], ['gaji', 'Slip Gaji'], ['laporan', 'Laporan Absensi'], ['rekap', 'Rekap Proyek']];

  /* ---------- util ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function fmt(s) { var d = parse(s); return HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BLN[d.getMonth()] + ' ' + d.getFullYear(); }
  function fmtS(s) { var d = parse(s); return d.getDate() + ' ' + BLN[d.getMonth()]; }
  function fmtL(s) { var d = parse(s); return d.getDate() + ' ' + BLN[d.getMonth()] + ' ' + d.getFullYear(); }
  function rp(n) { return 'Rp ' + Math.round(+n || 0).toLocaleString('id-ID'); }
  function jam(n) { return String(+n).replace('.', ','); }
  function todayStr() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }); }
  function periodeStart(s) { var d = parse(s); return addDays(s, -((d.getDay() - 5 + 7) % 7)); } // Jumat
  var tt;
  function toast(m, bad) { var t = $('#toast'); t.textContent = m; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(tt); tt = setTimeout(function () { t.className = 'toast'; }, 3500); }
  function ok(r) { if (r.error) throw r.error; return r.data; }
  function fail(e) { toast(e.message || 'Terjadi kesalahan', true); }
  function loading() { $('#page').innerHTML = '<p class="muted center" style="padding:40px"><span class="spinner spinner-dark"></span></p>'; }

  /* ---------- dialog ---------- */
  function dialog(o) {
    var d = $('#dialog'), f = $('#dlg-form'), err = $('#dlg-err'), okb = $('#dlg-ok');
    $('#dlg-title').textContent = o.title; $('#dlg-body').innerHTML = o.body; okb.textContent = o.ok || 'Simpan'; err.classList.add('hidden'); d.classList.remove('hidden');
    if (o.init) o.init(f);
    var first = f.querySelector('input,select'); if (first) first.focus();
    function close() { d.classList.add('hidden'); f.onsubmit = null; $('#dlg-cancel').onclick = null; }
    $('#dlg-cancel').onclick = close;
    f.onsubmit = function (e) {
      e.preventDefault(); okb.disabled = true; err.classList.add('hidden');
      Promise.resolve().then(function () { return o.submit(new FormData(f)); }).then(function () { close(); }).catch(function (x) { err.textContent = x.message || 'Gagal'; err.classList.remove('hidden'); }).then(function () { okb.disabled = false; });
    };
  }
  // kolom proyek yang dicari dengan mengetik (mengambil dari Data Proyek), bukan dropdown
  function proyekField(list, selId) {
    S.pjList = list;
    var cur = list.filter(function (p) { return String(p.id) === String(selId); })[0];
    return '<div class="field pj"><span>Proyek</span><input type="text" class="pj-q" autocomplete="off" spellcheck="false" placeholder="Ketik untuk mencari proyek" value="' + esc(cur ? cur.nama : '') + '">' +
      '<input type="hidden" name="proyek" value="' + (cur ? cur.id : '') + '"><div class="pj-sugg" style="display:none;border:1.5px solid var(--line);border-radius:12px;margin-top:6px;max-height:190px;overflow:auto"></div></div>';
  }
  function pjRender(wrap, tampil, semua) {
    var box = wrap.querySelector('.pj-sugg'); if (!tampil) { box.style.display = 'none'; return; }
    var q = semua ? '' : wrap.querySelector('.pj-q').value.trim().toLowerCase();
    var h = (S.pjList || []).filter(function (p) { return !q || p.nama.toLowerCase().indexOf(q) >= 0; }).slice(0, 30);
    var st = 'display:block;width:100%;text-align:left;padding:11px 14px;border:0;border-bottom:1px solid var(--line);background:#fff;cursor:pointer;font-weight:500';
    box.innerHTML = h.length ? h.map(function (p) { return '<button type="button" data-a="pj-pilih" data-id="' + p.id + '" data-nama="' + esc(p.nama) + '" style="' + st + '">' + esc(p.nama) + '</button>'; }).join('') : '<div class="muted small" style="padding:11px 14px">Proyek tidak ditemukan di data proyek</div>';
    box.style.display = 'block';
  }
  function selOpts(list, sel, blank) {
    return (blank ? '<option value="">' + blank + '</option>' : '') + list.map(function (x) { return '<option value="' + x.id + '"' + (String(x.id) === String(sel) ? ' selected' : '') + '>' + esc(x.nama) + '</option>'; }).join('');
  }

  /* ---------- data dasar ---------- */
  function muatDasar() {
    return Promise.all([
      sb.from('tukang').select('*').eq('aktif', true).order('nama'),
      sb.from('proyek').select('*').order('nama'),
      sb.from('pengaturan').select('*').eq('id', 1).maybeSingle()
    ]).then(function (r) { S.tukang = ok(r[0]); S.proyek = ok(r[1]); if (ok(r[2])) S.usaha = ok(r[2]); });
  }
  function defaultFilter() { var m = periodeStart(todayStr()); return { dari: m, sampai: addDays(m, 6), tukang: '', proyek: '' }; }

  /* ---------- navigasi ---------- */
  function nav() {
    $('#nav').innerHTML = TABS.map(function (t) { return '<button type="button" data-tab="' + t[0] + '" class="' + (S.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') +
      '<button type="button" data-tab="' + S.tab + '" style="margin-left:auto">↻ Muat ulang</button>';
  }
  function go(tab, silent) {
    S.tab = tab; nav(); if (!silent) loading();
    var fn = { tukang: pTukang, proyek: pProyek, absensi: pAbsensi, lembur: pLembur, gaji: pGaji, laporan: pLaporan, rekap: pRekap }[tab];
    muatDasar().then(fn).catch(fail);
  }

  /* ================= DATA TUKANG ================= */
  function pTukang() {
    var rows = S.tukang.map(function (t) {
      return '<tr><td><b>' + esc(t.nama) + '</b></td><td>' + esc(t.jabatan) + '</td><td class="n">' + rp(t.gaji_harian) + '</td><td class="n">' + rp(t.tarif_lembur) + '</td>' +
        '<td class="acts"><button class="btn btn-sm" data-a="edit-tukang" data-id="' + t.id + '">Edit</button>' +
        '<button class="btn btn-danger btn-sm" data-a="hapus-tukang" data-id="' + t.id + '">Hapus</button></td></tr>';
    }).join('');
    $('#page').innerHTML = '<div class="bar"><div class="grow"><h2>Data Tukang</h2><p class="muted small">Nama harus unik. Tukang masuk dengan mengetik nama ini, dari HP atau perangkat mana saja.</p></div>' +
      '<button class="btn btn-primary" data-a="tambah-tukang">+ Tambah Tukang</button></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Nama</th><th>Jabatan</th><th class="n">Gaji harian</th><th class="n">Lembur / jam</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" class="center muted" style="padding:28px">Belum ada tukang</td></tr>') + '</tbody></table></div>';
  }
  function formTukang(t) {
    t = t || {};
    return '<label class="field"><span>Nama</span><input name="nama" value="' + esc(t.nama || '') + '" required></label>' +
      '<label class="field"><span>Jabatan</span><input name="jabatan" value="' + esc(t.jabatan || '') + '" placeholder="contoh: Tukang Besi"></label>' +
      '<label class="field"><span>Gaji harian (Rp)</span><input name="gaji" type="number" inputmode="numeric" min="0" step="1000" value="' + (t.gaji_harian != null ? t.gaji_harian : '') + '" required></label>' +
      '<label class="field"><span>Tarif lembur per jam (Rp)</span><input name="tarif" type="number" inputmode="numeric" min="0" step="500" value="' + (t.tarif_lembur != null ? t.tarif_lembur : '') + '" required></label>';
  }
  function simpanTukang(id) {
    return function (fd) {
      var v = { nama: String(fd.get('nama')).trim(), jabatan: String(fd.get('jabatan')).trim(), gaji_harian: +fd.get('gaji'), tarif_lembur: +fd.get('tarif') };
      if (!v.nama) throw new Error('Nama harus diisi');
      if (!(v.gaji_harian >= 0) || !(v.tarif_lembur >= 0)) throw new Error('Gaji dan tarif harus angka');
      var q = id ? sb.from('tukang').update(v).eq('id', id) : sb.from('tukang').insert(v);
      return q.then(function (r) {
        if (r.error) throw new Error(r.error.code === '23505' ? 'Nama tukang sudah ada' : r.error.message);
        toast('Tersimpan'); go('tukang');
      });
    };
  }
  function tukangById(id) { return S.tukang.filter(function (t) { return String(t.id) === String(id); })[0]; }
  function hapusDenganFallback(tabel, id, label, bisaNonaktif) {
    if (!confirm('Hapus ' + label + '?')) return;
    sb.from(tabel).delete().eq('id', id).then(function (r) {
      if (!r.error) { toast('Dihapus'); return go(S.tab); }
      if (r.error.code === '23503' && bisaNonaktif) {
        if (!confirm(label + ' sudah punya riwayat absensi sehingga tidak bisa dihapus permanen.\nNonaktifkan saja? Riwayat dan slip lama tetap aman.')) return;
        return sb.from(tabel).update({ aktif: false }).eq('id', id).then(function (r2) { if (r2.error) throw r2.error; toast('Dinonaktifkan'); go(S.tab); });
      }
      throw r.error;
    }).catch(fail);
  }

  /* ================= DATA PROYEK ================= */
  function pProyek() {
    var rows = S.proyek.map(function (p) {
      return '<tr><td><b>' + esc(p.nama) + '</b></td><td>' + (p.aktif ? '<span class="pill">aktif</span>' : '<span class="pill bad">nonaktif</span>') + '</td>' +
        '<td class="acts"><button class="btn btn-sm" data-a="edit-proyek" data-id="' + p.id + '">Edit</button>' +
        '<button class="btn btn-sm" data-a="toggle-proyek" data-id="' + p.id + '">' + (p.aktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>' +
        '<button class="btn btn-danger btn-sm" data-a="hapus-proyek" data-id="' + p.id + '">Hapus</button></td></tr>';
    }).join('');
    $('#page').innerHTML = '<div class="bar"><div class="grow"><h2>Data Proyek</h2><p class="muted small">Proyek aktif muncul sebagai pilihan di HP tukang. Tambahkan proyek baru di sini.</p></div>' +
      '<button class="btn btn-primary" data-a="tambah-proyek">+ Tambah Proyek</button></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>Nama proyek</th><th>Status</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" class="center muted" style="padding:28px">Belum ada proyek</td></tr>') + '</tbody></table></div>';
  }
  function simpanProyek(id) {
    return function (fd) {
      var nama = String(fd.get('nama')).trim(); if (!nama) throw new Error('Nama proyek harus diisi');
      var q = id ? sb.from('proyek').update({ nama: nama }).eq('id', id) : sb.from('proyek').insert({ nama: nama });
      return q.then(function (r) { if (r.error) throw new Error(r.error.code === '23505' ? 'Nama proyek sudah ada' : r.error.message); toast('Tersimpan'); go('proyek'); });
    };
  }

  /* ================= FILTER bersama ================= */
  function barFilter(denganProyek) {
    var f = S.f;
    return '<div class="bar"><label class="field"><span>Dari</span><input type="date" id="f-dari" value="' + f.dari + '"></label>' +
      '<label class="field"><span>Sampai</span><input type="date" id="f-sampai" value="' + f.sampai + '"></label>' +
      '<label class="field"><span>Tukang</span><select id="f-tukang">' + selOpts(S.tukang, f.tukang, 'Semua') + '</select></label>' +
      (denganProyek ? '<label class="field"><span>Proyek</span><select id="f-proyek">' + selOpts(S.proyek, f.proyek, 'Semua') + '</select></label>' : '') + '</div>';
  }
  function bacaFilter() {
    S.f.dari = $('#f-dari').value || S.f.dari; S.f.sampai = $('#f-sampai').value || S.f.sampai;
    S.f.tukang = $('#f-tukang').value; if ($('#f-proyek')) S.f.proyek = $('#f-proyek').value;
    if (S.f.sampai < S.f.dari) S.f.sampai = S.f.dari;
  }
  function query(tabel, kolom) {
    var q = sb.from(tabel).select(kolom).gte('tanggal', S.f.dari).lte('tanggal', S.f.sampai).order('tanggal', { ascending: false }).order('id', { ascending: false }).limit(5000);
    if (S.f.tukang) q = q.eq('tukang_id', S.f.tukang);
    if (S.f.proyek) q = q.eq('proyek_id', S.f.proyek);
    return q;
  }

  /* ================= ABSENSI ================= */
  function pAbsensi() {
    if (!S.f) S.f = defaultFilter();
    $('#page').innerHTML = '<div class="bar"><div class="grow"><h2>Absensi</h2></div><button class="btn btn-primary" data-a="tambah-absensi">+ Tambah Absensi</button></div>' + barFilter(true) + '<div id="hasil"></div>';
    query('absensi', 'id,tanggal,kegiatan,tukang_id,proyek_id,tukang(nama),proyek(nama)').then(function (r) {
      var d = ok(r), hari = {}; d.forEach(function (x) { hari[x.tukang_id + '|' + x.tanggal] = 1; });
      $('#hasil').innerHTML = '<div class="sum"><div class="card"><b>' + d.length + '</b><span>catatan masuk</span></div><div class="card"><b>' + Object.keys(hari).length + '</b><span>hari kerja (gaji)</span></div></div>' +
        '<div class="tbl-wrap"><table><thead><tr><th>Tanggal</th><th>Tukang</th><th>Proyek</th><th>Kegiatan</th><th></th></tr></thead><tbody>' +
        (d.map(function (x) { return '<tr><td>' + fmt(x.tanggal) + '</td><td>' + esc(x.tukang && x.tukang.nama) + '</td><td>' + esc(x.proyek && x.proyek.nama) + '</td><td style="white-space:normal;min-width:200px">' + esc(x.kegiatan) + '</td><td class="acts"><button class="btn btn-sm" data-a="edit-absensi" data-id="' + x.id + '" data-tid="' + x.tukang_id + '" data-tnama="' + esc(x.tukang && x.tukang.nama) + '" data-tgl="' + x.tanggal + '" data-pid="' + x.proyek_id + '" data-pnama="' + esc(x.proyek && x.proyek.nama) + '" data-keg="' + esc(x.kegiatan) + '">Edit</button><button class="btn btn-danger btn-sm" data-a="hapus-absensi" data-id="' + x.id + '">Hapus</button></td></tr>'; }).join('') || '<tr><td colspan="5" class="center muted" style="padding:28px">Tidak ada data</td></tr>') + '</tbody></table></div>';
    }).catch(fail);
  }
  function formTambah(tabel) {
    return '<label class="field"><span>Tukang</span><select name="tukang" required>' + selOpts(S.tukang, '', '— pilih —') + '</select></label>' +
      '<label class="field"><span>Tanggal</span><input type="date" name="tanggal" value="' + todayStr() + '" required></label>' +
      proyekField(S.proyek.filter(function (p) { return p.aktif; }), '') +
      (tabel === 'lembur' ? '<label class="field"><span>Jam lembur</span><input name="jam" type="number" min="0.5" max="12" step="0.5" required></label>' : '') +
      '<label class="field"><span>Kegiatan</span><textarea name="kegiatan" rows="2" maxlength="200" required></textarea></label>';
  }
  function simpanBaru(tabel) {
    return function (fd) {
      var v = { tukang_id: +fd.get('tukang'), tanggal: fd.get('tanggal'), proyek_id: +fd.get('proyek') };
      if (!v.proyek_id) throw new Error('Pilih proyek dari daftar yang muncul saat mengetik');
      if (!v.tukang_id || !v.tanggal) throw new Error('Lengkapi semua isian');
      v.kegiatan = String(fd.get('kegiatan')).trim(); if (v.kegiatan.length < 3) throw new Error('Kegiatan harus diisi');
      if (tabel === 'lembur') v.jam = +fd.get('jam');
      var q = tabel === 'lembur' ? sb.from('lembur').upsert(v, { onConflict: 'tukang_id,tanggal,proyek_id' }) : sb.from('absensi').insert(v);
      return q.then(function (r) { if (r.error) throw new Error(r.error.code === '23505' ? 'Data sudah ada' : r.error.message); toast('Tersimpan'); go(tabel); });
    };
  }

  // admin mengoreksi catatan masuk: tukang, tanggal, proyek, kegiatan. Lembur di hari/proyek yang sama ikut dipindahkan.
  function editAbsensi(d) {
    var tk = S.tukang.slice(); if (!tk.some(function (t) { return String(t.id) === d.tid; })) tk.push({ id: +d.tid, nama: d.tnama + ' (nonaktif)' });
    var pr = S.proyek.filter(function (p) { return p.aktif || String(p.id) === d.pid; });
    dialog({ title: 'Edit absensi', ok: 'Simpan perubahan',
      body: '<label class="field"><span>Tukang</span><select name="tukang" required>' + selOpts(tk, d.tid) + '</select></label>' +
        '<label class="field"><span>Tanggal</span><input type="date" name="tanggal" value="' + d.tgl + '" required></label>' +
        proyekField(pr, d.pid) +
        '<label class="field"><span>Kegiatan</span><textarea name="kegiatan" rows="3" maxlength="200">' + esc(d.keg || '') + '</textarea></label>',
      submit: function (fd) {
        var baru = { tukang_id: +fd.get('tukang'), tanggal: fd.get('tanggal'), proyek_id: +fd.get('proyek'), kegiatan: String(fd.get('kegiatan')).trim() };
        if (!baru.proyek_id) throw new Error('Pilih proyek dari daftar yang muncul saat mengetik');
        if (!baru.tukang_id || !baru.tanggal) throw new Error('Lengkapi semua isian');
        var lama = { tukang_id: +d.tid, tanggal: d.tgl, proyek_id: +d.pid };
        var berubah = baru.tukang_id !== lama.tukang_id || baru.tanggal !== lama.tanggal || baru.proyek_id !== lama.proyek_id;
        return sb.from('absensi').update(baru).eq('id', d.id).then(function (r) {
          if (r.error) throw new Error(r.error.code === '23505' ? 'Tukang ini sudah punya absensi di proyek dan tanggal tersebut' : r.error.message);
          if (!berubah) return;
          // pindahkan lembur yang melekat pada absensi ini
          return sb.from('lembur').update({ tukang_id: baru.tukang_id, tanggal: baru.tanggal, proyek_id: baru.proyek_id })
            .eq('tukang_id', lama.tukang_id).eq('tanggal', lama.tanggal).eq('proyek_id', lama.proyek_id).then(function (r2) {
              if (!r2.error) return;
              return sb.from('absensi').update({ tukang_id: lama.tukang_id, tanggal: lama.tanggal, proyek_id: lama.proyek_id, kegiatan: d.keg || '' }).eq('id', d.id).then(function () {
                throw new Error('Lembur tidak bisa dipindahkan (' + r2.error.message + '). Perubahan dibatalkan.');
              });
            });
        }).then(function () { toast('Absensi diperbarui'); go('absensi'); });
      } });
  }

  /* ================= LEMBUR ================= */
  function pLembur() {
    if (!S.f) S.f = defaultFilter();
    $('#page').innerHTML = '<div class="bar"><div class="grow"><h2>Lembur</h2></div><button class="btn btn-primary" data-a="tambah-lembur">+ Tambah Lembur</button></div>' + barFilter(true) + '<div id="hasil"></div>';
    query('lembur', 'id,tanggal,jam,kegiatan,tukang_id,proyek_id,tukang(nama),proyek(nama)').then(function (r) {
      var d = ok(r), tot = d.reduce(function (a, x) { return a + +x.jam; }, 0);
      $('#hasil').innerHTML = '<div class="sum"><div class="card"><b>' + jam(tot) + ' jam</b><span>total lembur</span></div></div>' +
        '<div class="tbl-wrap"><table><thead><tr><th>Tanggal</th><th>Tukang</th><th>Proyek</th><th>Kegiatan</th><th class="n">Jam</th><th></th></tr></thead><tbody>' +
        (d.map(function (x) { return '<tr><td>' + fmt(x.tanggal) + '</td><td>' + esc(x.tukang && x.tukang.nama) + '</td><td>' + esc(x.proyek && x.proyek.nama) + '</td><td style="white-space:normal;min-width:200px">' + esc(x.kegiatan) + '</td><td class="n">' + jam(x.jam) + '</td><td class="acts"><button class="btn btn-sm" data-a="edit-lembur" data-id="' + x.id + '" data-jam="' + x.jam + '" data-keg="' + esc(x.kegiatan) + '">Ubah</button><button class="btn btn-danger btn-sm" data-a="hapus-lembur" data-id="' + x.id + '">Hapus</button></td></tr>'; }).join('') || '<tr><td colspan="6" class="center muted" style="padding:28px">Tidak ada data</td></tr>') + '</tbody></table></div>';
    }).catch(fail);
  }

  /* ================= SLIP GAJI ================= */
  function jumatSetelah(d) { var w = parse(d).getDay(); return addDays(d, w === 5 ? 7 : (5 - w + 7) % 7); }
  function selisihHari(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function pGaji() {
    if (!S.g) { var m0 = periodeStart(todayStr()); S.g = { dari: m0, sampai: addDays(m0, 6), bayar: addDays(m0, 7), manual: false }; }
    var g = S.g, salah = g.sampai < g.dari ? 'Tanggal sampai tidak boleh sebelum tanggal dari.' : (selisihHari(g.dari, g.sampai) > 31 ? 'Rentang maksimal 31 hari.' : '');
    var rentang = salah ? Promise.resolve([null, [], [], []]) : Promise.all([
      sb.from('periode_gaji').select('*').eq('tanggal_mulai', g.dari).eq('tanggal_selesai', g.sampai).maybeSingle(),
      sb.from('absensi').select('tukang_id,tanggal,kegiatan,proyek(nama)').gte('tanggal', g.dari).lte('tanggal', g.sampai).order('tanggal'),
      sb.from('lembur').select('tukang_id,tanggal,jam,kegiatan,proyek(nama)').gte('tanggal', g.dari).lte('tanggal', g.sampai).order('tanggal'),
    ]);
    Promise.all([rentang, sb.from('periode_gaji').select('id,tanggal_mulai,tanggal_selesai,tanggal_bayar,status').order('tanggal_mulai', { ascending: false }).limit(8)]).then(function (rr) {
      var r = rr[0], daftar = ok(rr[1]) || [];
      var per = salah ? null : ok(r[0]), abs = salah ? [] : ok(r[1]), lem = salah ? [] : ok(r[2]);
      if (per && !g.manual) g.bayar = per.tanggal_bayar;
      var tersimpan = daftar.length ? '<div class="bar"><span class="muted small">Periode tersimpan:</span>' + daftar.map(function (p) {
        return '<button class="btn btn-sm" data-a="pilih-per" data-d="' + p.tanggal_mulai + '" data-s="' + p.tanggal_selesai + '" data-b="' + p.tanggal_bayar + '">' + fmtS(p.tanggal_mulai) + ' – ' + fmtS(p.tanggal_selesai) + (p.status === 'final' ? ' ✓' : '') + '</button>';
      }).join('') + '</div>' : '';
      var head = '<div class="bar"><div class="grow"><h2>Slip Gaji</h2><p class="muted small">Pilih rentang tanggal bebas (misalnya termasuk Sabtu dan Minggu). Tanggal bayar bawaan: Jumat setelah tanggal sampai.</p></div></div>' + tersimpan +
        '<div class="bar"><label class="field"><span>Dari tanggal</span><input type="date" id="g-dari" value="' + g.dari + '"></label>' +
        '<label class="field"><span>Sampai tanggal</span><input type="date" id="g-sampai" value="' + g.sampai + '"></label>' +
        '<label class="field"><span>Tanggal bayar</span><input type="date" id="g-bayar" value="' + g.bayar + '"></label></div>' +
        (salah ? '<p class="alert alert-bad">' + salah + '</p>' :
        '<div class="card" style="margin-bottom:16px"><b>' + fmt(g.dari) + ' – ' + fmt(g.sampai) + '</b> <span class="muted small">(' + (selisihHari(g.dari, g.sampai) + 1) + ' hari)</span><br><span class="muted small">Dibayar ' + fmt(g.bayar) + ' · Status: ' +
        (per ? '<span class="pill ' + (per.status === 'final' ? '' : 'warn') + '">' + per.status + '</span>' : '<span class="pill warn">belum dihitung</span>') + '</span></div>');
      var act = salah ? '' : '<div class="bar">' + (!per || per.status === 'terbuka' ? '<button class="btn btn-primary" data-a="hitung">' + (per ? 'Hitung ulang slip' : 'Hitung slip') + '</button>' : '') +
        (per && per.status === 'terbuka' ? '<button class="btn" data-a="finalkan" data-id="' + per.id + '">Finalkan periode</button><button class="btn btn-danger" data-a="hapus-periode" data-id="' + per.id + '">Hapus periode</button>' : '') +
        (per && per.status === 'final' ? '<button class="btn" data-a="buka" data-id="' + per.id + '">Buka kembali</button>' : '') + '</div>';
      if (salah) { $('#page').innerHTML = head; return; }
      if (!per) { $('#page').innerHTML = head + act + '<p class="muted">Tekan “Hitung slip” untuk membuat slip dari data absensi dan lembur pada rentang ini.</p>'; return; }
      return sb.from('slip_gaji').select('*').eq('periode_id', per.id).order('nama_tukang').then(function (r2) {
        var slips = ok(r2); S.slipCache = { per: per, slips: slips, abs: abs, lem: lem };
        var total = slips.reduce(function (a, s) { return a + +s.total_dibayar; }, 0);
        var rows = slips.map(function (s) {
          return '<tr><td><b>' + esc(s.nama_tukang) + '</b><br><span class="muted small">' + esc(s.jabatan) + '</span></td><td class="n">' + s.jumlah_hari + '</td><td class="n">' + jam(s.jam_lembur) + '</td>' +
            '<td class="n">' + rp(s.upah_pokok) + '</td><td class="n">' + rp(s.upah_lembur) + '</td><td class="n">' + rp(s.bonus) + '</td><td class="n">' + rp(s.potongan) + '</td><td class="n"><b>' + rp(s.total_dibayar) + '</b></td>' +
            '<td class="acts">' + (per.status === 'terbuka' ? '<button class="btn btn-sm" data-a="edit-slip" data-id="' + s.id + '">Bonus/Potongan</button>' : '') + '<button class="btn btn-sm" data-a="cetak-slip" data-id="' + s.id + '">Cetak</button></td></tr>';
        }).join('');
        $('#page').innerHTML = head + act + '<div class="sum"><div class="card"><b>' + slips.length + '</b><span>slip</span></div><div class="card"><b>' + rp(total) + '</b><span>total dibayarkan</span></div></div>' +
          (slips.length ? '<div class="bar"><button class="btn" data-a="cetak-semua">Cetak semua slip</button><button class="btn" data-a="cetak-rekap">Cetak rekap gaji</button></div>' : '') +
          '<div class="tbl-wrap"><table><thead><tr><th>Tukang</th><th class="n">Hari</th><th class="n">Jam lembur</th><th class="n">Upah pokok</th><th class="n">Upah lembur</th><th class="n">Bonus</th><th class="n">Potongan</th><th class="n">Total</th><th></th></tr></thead><tbody>' +
          (rows || '<tr><td colspan="9" class="center muted" style="padding:28px">Tidak ada absensi di periode ini</td></tr>') + '</tbody></table></div>';
      });
    }).catch(fail);
  }

  /* ---------- cetak ---------- */
  function kop(judul, sub, logoSaja) {
    return '<div class="kop"><img src="assets/logo.png" alt="">' + (logoSaja ? '' : '<div><h2>' + esc(S.usaha.nama_usaha) + '</h2>' + (S.usaha.alamat_usaha ? '<div>' + esc(S.usaha.alamat_usaha) + '</div>' : '') + '</div>') + '<div style="flex:1;text-align:right"><h1>' + judul + '</h1><div>' + sub + '</div></div></div>';
  }
  function cetak(html, landscape) {
    $('#print').innerHTML = html;
    var st = document.createElement('style'); st.id = 'pg'; st.textContent = '@media print{@page{size:A4 ' + (landscape ? 'landscape' : 'portrait') + ';margin:0}}'; document.head.appendChild(st);
    document.body.classList.add('printing');
    var done = function () { document.body.classList.remove('printing'); var p = $('#pg'); if (p) p.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(function () { window.print(); }, 150);
  }
  function slipHtml(s, c) {
    var per = c.per, by = {};
    function itm(t, pn) { var k = t + '|' + pn; return by[k] = by[k] || { t: t, p: pn, k: '', l: 0, kl: '' }; }
    c.abs.filter(function (a) { return a.tukang_id === s.tukang_id; }).forEach(function (a) { itm(a.tanggal, (a.proyek && a.proyek.nama) || '-').k = a.kegiatan || ''; });
    c.lem.filter(function (l) { return l.tukang_id === s.tukang_id; }).forEach(function (l) { var x = itm(l.tanggal, (l.proyek && l.proyek.nama) || '-'); x.l += +l.jam; x.kl = l.kegiatan || ''; });
    var rinci = Object.keys(by).sort().map(function (k, i) {
      var x = by[k];
      return '<tr><td>' + (i + 1) + '</td><td>' + fmt(x.t) + '</td><td>' + esc(x.p) + '</td><td>' + esc(x.k) + (x.kl ? '<br><i>Lembur: ' + esc(x.kl) + '</i>' : '') + '</td><td class="n">' + (x.l ? jam(x.l) + ' jam' : '-') + '</td></tr>';
    }).join('');
    return '<div class="slip">' + kop('SLIP GAJI', 'Periode ' + fmtL(per.tanggal_mulai) + ' – ' + fmtL(per.tanggal_selesai), true) +
      '<div class="meta"><div>Nama: <b>' + esc(s.nama_tukang) + '</b></div><div>Tanggal bayar: <b>' + fmtL(per.tanggal_bayar) + '</b></div><div>Jabatan: ' + esc(s.jabatan || '-') + '</div><div>Jumlah hari kerja: ' + s.jumlah_hari + ' hari</div></div>' +
      '<table><thead><tr><th>Keterangan</th><th class="n">Jumlah</th><th class="n">Tarif</th><th class="n">Nilai</th></tr></thead><tbody>' +
      '<tr><td>Gaji harian</td><td class="n">' + s.jumlah_hari + ' hari</td><td class="n">' + rp(s.gaji_harian) + '</td><td class="n">' + rp(s.upah_pokok) + '</td></tr>' +
      '<tr><td>Lembur</td><td class="n">' + jam(s.jam_lembur) + ' jam</td><td class="n">' + rp(s.tarif_lembur) + '</td><td class="n">' + rp(s.upah_lembur) + '</td></tr>' +
      (+s.bonus ? '<tr><td colspan="3">Bonus' + (s.catatan ? ' (' + esc(s.catatan) + ')' : '') + '</td><td class="n">' + rp(s.bonus) + '</td></tr>' : '') +
      (+s.potongan ? '<tr><td colspan="3">Potongan' + (s.catatan && !+s.bonus ? ' (' + esc(s.catatan) + ')' : '') + '</td><td class="n">- ' + rp(s.potongan) + '</td></tr>' : '') +
      '<tr class="total"><td colspan="3">TOTAL DITERIMA</td><td class="n">' + rp(s.total_dibayar) + '</td></tr></tbody></table>' +
      (rinci ? '<p class="sub">Rincian kehadiran</p><table><thead><tr><th style="width:28px">No</th><th>Tanggal</th><th>Proyek</th><th>Kegiatan</th><th class="n">Lembur</th></tr></thead><tbody>' + rinci + '</tbody></table>' : '') +
      '<div class="ttd"><div>Penerima<br><br><br><br>( ' + esc(s.nama_tukang) + ' )</div><div>Admin<br><br><br><br>( ................ )</div></div></div>';
  }

  /* ================= LAPORAN ================= */
  function pLaporan() {
    if (!S.f) S.f = defaultFilter();
    $('#page').innerHTML = '<div class="bar"><div class="grow"><h2>Laporan Absensi</h2><p class="muted small">Rekap per tukang untuk rentang tanggal (maksimal 31 hari).</p></div><button class="btn btn-primary" data-a="cetak-laporan">Cetak laporan</button></div>' + barFilter(false) + '<div id="hasil"></div>';
    var sel = S.f.dari, n = 0, tanggal = [];
    for (var d = S.f.dari; d <= S.f.sampai && n < 31; d = addDays(d, 1), n++) tanggal.push(d);
    var qa = sb.from('absensi').select('tukang_id,tanggal,proyek(nama)').gte('tanggal', S.f.dari).lte('tanggal', S.f.sampai).limit(10000);
    var ql = sb.from('lembur').select('tukang_id,tanggal,jam').gte('tanggal', S.f.dari).lte('tanggal', S.f.sampai).limit(10000);
    if (S.f.tukang) { qa = qa.eq('tukang_id', S.f.tukang); ql = ql.eq('tukang_id', S.f.tukang); }
    Promise.all([qa, ql]).then(function (r) {
      var abs = ok(r[0]), lem = ok(r[1]), cell = {}, ljam = {};
      abs.forEach(function (a) { var k = a.tukang_id + '|' + a.tanggal; (cell[k] = cell[k] || []).push(a.proyek && a.proyek.nama); });
      lem.forEach(function (l) { var k = l.tukang_id + '|' + l.tanggal; ljam[k] = (ljam[k] || 0) + +l.jam; });
      var daftar = S.tukang.filter(function (t) { return !S.f.tukang || String(t.id) === S.f.tukang; });
      var rows = daftar.map(function (t, i) {
        var hari = 0, lj = 0;
        var tds = tanggal.map(function (d) {
          var k = t.id + '|' + d, c = cell[k], l = ljam[k]; if (c) hari++; if (l) lj += l;
          return '<td style="text-align:center">' + (c ? esc(c.join(' / ')) : '') + (l ? '<br><i>lembur ' + jam(l) + 'j</i>' : '') + '</td>';
        }).join('');
        return { hari: hari, lj: lj, html: '<tr><td>' + (i + 1) + '</td><td><b>' + esc(t.nama) + '</b><br>' + esc(t.jabatan) + '</td>' + tds + '<td style="text-align:center"><b>' + hari + '</b></td><td style="text-align:center"><b>' + jam(lj) + '</b></td></tr>' };
      }).filter(function (x) { return x.hari || x.lj || S.f.tukang; });
      var ths = tanggal.map(function (d) { return '<th style="text-align:center">' + HARI[parse(d).getDay()] + '<br>' + fmtS(d) + '</th>'; }).join('');
      var tabel = '<table style="width:100%"><thead><tr><th>No</th><th>Tukang</th>' + ths + '<th>Hari</th><th>Lembur (jam)</th></tr></thead><tbody>' + (rows.map(function (x) { return x.html; }).join('') || '<tr><td colspan="' + (tanggal.length + 4) + '" style="text-align:center">Tidak ada data</td></tr>') + '</tbody></table>';
      S.laporanHtml = kop('LAPORAN ABSENSI', fmtL(S.f.dari) + ' – ' + fmtL(S.f.sampai)) + tabel + '<p style="margin-top:6px;font-size:10px">Dicetak ' + fmtL(todayStr()) + '. Gaji harian dihitung satu kali per tanggal masuk.</p>';
      $('#hasil').innerHTML = '<div class="tbl-wrap"><div class="doc">' + tabel + '</div></div>';
    }).catch(fail);
  }

  /* ================= REKAP PROYEK ================= */
  // ambil semua baris (PostgREST membatasi 1000 baris per permintaan)
  function semua(mk) {
    var hasil = [];
    function ambil(dari) {
      return mk().range(dari, dari + 999).then(function (r) {
        var d = ok(r) || []; hasil = hasil.concat(d);
        return d.length === 1000 ? ambil(dari + 1000) : hasil;
      });
    }
    return ambil(0);
  }
  function hr(n) { return String(+(+n).toFixed(2)).replace('.', ','); }
  function pRekap() {
    if (!S.rk) { var h = todayStr(); S.rk = { dari: h.slice(0, 8) + '01', sampai: h, q: '', ran: false }; }
    var r = S.rk;
    $('#page').innerHTML = '<div class="bar"><div class="grow"><h2>Rekap Proyek</h2><p class="muted small">Hitung berapa tukang dan berapa upah yang dihabiskan sebuah proyek pada rentang tanggal tertentu. Kosongkan nama proyek untuk melihat semua proyek.</p></div></div>' +
      '<div class="bar"><label class="field"><span>Dari tanggal</span><input type="date" id="r-dari" value="' + r.dari + '"></label>' +
      '<label class="field"><span>Sampai tanggal</span><input type="date" id="r-sampai" value="' + r.sampai + '"></label>' +
      '<div class="field grow" style="min-width:220px;position:relative"><span>Cari proyek</span><input type="text" id="r-q" autocomplete="off" spellcheck="false" placeholder="Ketik nama proyek (kosong = semua)" value="' + esc(r.q) + '">' +
      '<div id="r-sugg" style="display:none;position:absolute;left:0;right:0;top:100%;margin-top:4px;background:#fff;border:1.5px solid var(--line);border-radius:12px;box-shadow:var(--shadow);max-height:270px;overflow:auto;z-index:20"></div></div>' +
      '<button class="btn btn-primary" data-a="rekap-hitung" style="min-height:42px">Hitung rekap</button></div><div id="hasil"></div>';
    if (r.ran) hitungRekap();
  }
  function renderSugg(tampil) {
    var box = $('#r-sugg'), inp = $('#r-q'); if (!box || !inp) return;
    if (!tampil) { box.style.display = 'none'; return; }
    var q = inp.value.trim().toLowerCase();
    var h = S.proyek.filter(function (p) { return !q || p.nama.toLowerCase().indexOf(q) >= 0; }).slice(0, 10);
    var st = 'display:block;width:100%;text-align:left;padding:12px 14px;border:0;border-bottom:1px solid var(--line);background:#fff;cursor:pointer;font-weight:500';
    box.innerHTML = h.length ? h.map(function (p) { return '<button type="button" data-a="rekap-pilih" data-nama="' + esc(p.nama) + '" style="' + st + '">' + esc(p.nama) + (p.aktif ? '' : ' <span class="muted small">(nonaktif)</span>') + '</button>'; }).join('') : '<div class="muted small" style="padding:12px 14px">Proyek tidak ditemukan di data proyek</div>';
    box.style.display = 'block';
  }
  function hitungRekap() {
    var r = S.rk, box = $('#hasil');
    if (r.sampai < r.dari) { box.innerHTML = '<p class="alert alert-bad">Tanggal sampai tidak boleh sebelum tanggal dari.</p>'; return; }
    box.innerHTML = '<p class="muted center" style="padding:30px"><span class="spinner spinner-dark"></span></p>';
    var q = r.q.trim().toLowerCase();
    Promise.all([
      semua(function () { return sb.from('absensi').select('id,tukang_id,tanggal,proyek_id,kegiatan').gte('tanggal', r.dari).lte('tanggal', r.sampai).order('id'); }),
      semua(function () { return sb.from('lembur').select('id,tukang_id,tanggal,proyek_id,jam,kegiatan').gte('tanggal', r.dari).lte('tanggal', r.sampai).order('id'); }),
      semua(function () { return sb.from('tukang').select('id,nama,jabatan,gaji_harian,tarif_lembur').order('id'); })
    ]).then(function (x) {
      var abs = x[0], lem = x[1], tk = {};
      x[2].forEach(function (t) { tk[t.id] = t; });
      // jika tukang bekerja di >1 proyek pada hari yang sama, gaji harian dibagi rata antar proyek
      var jmlProyek = {};
      abs.forEach(function (a) { var k = a.tukang_id + '|' + a.tanggal; (jmlProyek[k] = jmlProyek[k] || {})[a.proyek_id] = 1; });
      var P = {};
      function ent(pid, tid) { var p = P[pid] = P[pid] || {}; return p[tid] = p[tid] || { hari: 0, jam: 0 }; }
      abs.forEach(function (a) { ent(a.proyek_id, a.tukang_id).hari += 1 / Object.keys(jmlProyek[a.tukang_id + '|' + a.tanggal]).length; });
      lem.forEach(function (l) { ent(l.proyek_id, l.tukang_id).jam += +l.jam; });
      // rincian per tanggal: siapa mengerjakan apa
      var R = {};
      function rr(pid, tid, tgl) { var m = R[pid] = R[pid] || {}, k = tgl + '|' + tid; return m[k] = m[k] || { tgl: tgl, tid: tid, keg: '', jam: 0, kegL: '' }; }
      abs.forEach(function (a) { rr(a.proyek_id, a.tukang_id, a.tanggal).keg = a.kegiatan || ''; });
      lem.forEach(function (l) { var e = rr(l.proyek_id, l.tukang_id, l.tanggal); e.jam += +l.jam; e.kegL = l.kegiatan || ''; });
      var terpilih = S.proyek.filter(function (p) { return !q || p.nama.toLowerCase().indexOf(q) >= 0; });
      var ringkas = terpilih.map(function (p) {
        var baris = Object.keys(P[p.id] || {}).map(function (tid) {
          var e = P[p.id][tid], t = tk[tid] || { nama: '(dihapus)', jabatan: '', gaji_harian: 0, tarif_lembur: 0 };
          var uh = Math.round(e.hari * t.gaji_harian), ul = Math.round(e.jam * t.tarif_lembur);
          return { t: t, hari: e.hari, jam: e.jam, uh: uh, ul: ul, total: uh + ul };
        }).sort(function (a, b) { return a.t.nama.localeCompare(b.t.nama); });
        var sum = baris.reduce(function (a, b) { a.hari += b.hari; a.jam += b.jam; a.uh += b.uh; a.ul += b.ul; a.total += b.total; return a; }, { hari: 0, jam: 0, uh: 0, ul: 0, total: 0 });
        return { p: p, baris: baris, n: baris.length, sum: sum };
      }).filter(function (x) { return x.n > 0 || terpilih.length === 1; });
      var judulPeriode = fmtL(r.dari) + ' – ' + fmtL(r.sampai);
      var catatan = '<p class="muted small" style="margin-top:10px">Upah dihitung dari gaji harian dan tarif lembur tukang saat ini. Jika seorang tukang bekerja di 2 proyek pada hari yang sama, gaji harian dibagi rata. Bonus dan potongan tidak ikut dihitung.</p>';
      if (!terpilih.length) { S.rekapHtml = ''; box.innerHTML = '<p class="alert alert-bad">Proyek “' + esc(r.q) + '” tidak ditemukan.</p>'; return; }
      if (terpilih.length === 1 || ringkas.length === 1 && q) {
        var d = ringkas[0] || { p: terpilih[0], baris: [], n: 0, sum: { hari: 0, jam: 0, uh: 0, ul: 0, total: 0 } };
        var tabel = '<table><thead><tr><th>No</th><th>Tukang</th><th>Jabatan</th><th class="n">Hari kerja</th><th class="n">Gaji harian</th><th class="n">Upah harian</th><th class="n">Jam lembur</th><th class="n">Tarif lembur</th><th class="n">Upah lembur</th><th class="n">Total</th></tr></thead><tbody>' +
          (d.baris.map(function (b, i) { return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(b.t.nama) + '</b></td><td>' + esc(b.t.jabatan) + '</td><td class="n">' + hr(b.hari) + '</td><td class="n">' + rp(b.t.gaji_harian) + '</td><td class="n">' + rp(b.uh) + '</td><td class="n">' + jam(b.jam) + '</td><td class="n">' + rp(b.t.tarif_lembur) + '</td><td class="n">' + rp(b.ul) + '</td><td class="n"><b>' + rp(b.total) + '</b></td></tr>'; }).join('') || '<tr><td colspan="10" style="text-align:center">Tidak ada absensi pada rentang ini</td></tr>') +
          '<tr class="total"><td colspan="3"><b>TOTAL</b></td><td class="n"><b>' + hr(d.sum.hari) + '</b></td><td></td><td class="n"><b>' + rp(d.sum.uh) + '</b></td><td class="n"><b>' + jam(d.sum.jam) + '</b></td><td></td><td class="n"><b>' + rp(d.sum.ul) + '</b></td><td class="n"><b>' + rp(d.sum.total) + '</b></td></tr></tbody></table>';
        var namaTk = function (id) { return (tk[id] || { nama: '(dihapus)' }).nama; };
        var rows = Object.keys(R[d.p.id] || {}).map(function (k) { return R[d.p.id][k]; }).sort(function (a, b) { return a.tgl < b.tgl ? -1 : a.tgl > b.tgl ? 1 : namaTk(a.tid).localeCompare(namaTk(b.tid)); });
        var rincian = '<table><thead><tr><th style="width:34px">No</th><th>Tanggal</th><th>Tukang</th><th>Kegiatan</th><th class="n">Lembur</th></tr></thead><tbody>' +
          (rows.map(function (x, i) { return '<tr><td>' + (i + 1) + '</td><td>' + fmt(x.tgl) + '</td><td><b>' + esc(namaTk(x.tid)) + '</b></td><td style="white-space:normal;min-width:220px">' + esc(x.keg) + (x.kegL ? '<br><i>Lembur: ' + esc(x.kegL) + '</i>' : '') + '</td><td class="n">' + (x.jam ? jam(x.jam) + ' jam' : '-') + '</td></tr>'; }).join('') || '<tr><td colspan="5" style="text-align:center">Tidak ada data</td></tr>') + '</tbody></table>';
        var daftarNama = d.baris.map(function (b) { return esc(b.t.nama); }).join(', ');
        S.rekapHtml = kop('REKAP PROYEK', esc(d.p.nama) + '<br>' + judulPeriode) +
          '<p style="margin-bottom:8px">Jumlah tukang: <b>' + d.n + ' orang</b>' + (daftarNama ? ' (' + daftarNama + ')' : '') + ' · Total hari kerja: <b>' + hr(d.sum.hari) + '</b> · Total upah: <b>' + rp(d.sum.total) + '</b></p><div class="doc">' + tabel + '<p class="sub">Rincian per tanggal</p>' + rincian + '</div>';
        box.innerHTML = '<div class="bar"><h3 class="grow">' + esc(d.p.nama) + ' <span class="muted small" style="font-weight:500">· ' + judulPeriode + '</span></h3><button class="btn" data-a="cetak-rekap-proyek">Cetak rekap</button></div>' +
          '<div class="sum"><div class="card"><b>' + d.n + ' tukang</b><span>jumlah tukang</span></div><div class="card"><b>' + hr(d.sum.hari) + '</b><span>total hari kerja</span></div><div class="card"><b>' + jam(d.sum.jam) + ' jam</b><span>total lembur</span></div><div class="card"><b>' + rp(d.sum.total) + '</b><span>total upah semua tukang</span></div></div>' +
          '<p class="muted small" style="margin-bottom:10px">Dikerjakan oleh: <b style="color:var(--ink)">' + (daftarNama || '-') + '</b></p>' +
          '<h3 style="margin:0 0 8px">Upah per tukang</h3><div class="tbl-wrap">' + tabel.replace('<tr class="total">', '<tr style="background:var(--g0)">') + '</div>' + catatan +
          '<h3 style="margin:22px 0 8px">Rincian per tanggal</h3><div class="tbl-wrap">' + rincian + '</div>';
      } else {
        var tot = ringkas.reduce(function (a, b) { a.n += b.n; a.hari += b.sum.hari; a.uh += b.sum.uh; a.ul += b.sum.ul; a.total += b.sum.total; return a; }, { n: 0, hari: 0, uh: 0, ul: 0, total: 0 });
        var tb = '<table><thead><tr><th>Proyek</th><th class="n">Jumlah tukang</th><th class="n">Hari kerja</th><th class="n">Upah harian</th><th class="n">Upah lembur</th><th class="n">Total upah</th><th></th></tr></thead><tbody>' +
          (ringkas.map(function (x) { return '<tr><td><b>' + esc(x.p.nama) + '</b></td><td class="n">' + x.n + '</td><td class="n">' + hr(x.sum.hari) + '</td><td class="n">' + rp(x.sum.uh) + '</td><td class="n">' + rp(x.sum.ul) + '</td><td class="n"><b>' + rp(x.sum.total) + '</b></td><td class="acts" style="border-bottom:0"><button class="btn btn-sm" data-a="rekap-detail" data-nama="' + esc(x.p.nama) + '">Detail</button></td></tr>'; }).join('') || '<tr><td colspan="7" style="text-align:center">Tidak ada absensi pada rentang ini</td></tr>') +
          '<tr><td><b>TOTAL</b></td><td class="n"><b>' + tot.n + '</b></td><td class="n"><b>' + hr(tot.hari) + '</b></td><td class="n"><b>' + rp(tot.uh) + '</b></td><td class="n"><b>' + rp(tot.ul) + '</b></td><td class="n"><b>' + rp(tot.total) + '</b></td><td></td></tr></tbody></table>';
        S.rekapHtml = kop('REKAP SEMUA PROYEK', judulPeriode) + '<div class="doc">' + tb.replace(/<td class="acts"[^>]*>.*?<\/td>/g, '').replace(/<th><\/th>/g, '').replace(/<td><\/td><\/tr><\/tbody>/, '</tr></tbody>').replace(/colspan="7"/, 'colspan="6"') + '</div>';
        box.innerHTML = '<div class="bar"><h3 class="grow">Semua proyek <span class="muted small" style="font-weight:500">· ' + judulPeriode + '</span></h3><button class="btn" data-a="cetak-rekap-proyek">Cetak rekap</button></div>' +
          '<p class="muted small" style="margin-bottom:10px">Jumlah tukang di baris TOTAL menjumlahkan tukang per proyek, jadi tukang yang bekerja di beberapa proyek terhitung di tiap proyek.</p>' +
          '<div class="tbl-wrap">' + tb + '</div>' + catatan;
      }
    }).catch(function (e) { box.innerHTML = ''; fail(e); });
  }

  /* ================= Pengaturan ================= */
  function dlgPengaturan() {
    dialog({ title: 'Pengaturan usaha', body: '<label class="field"><span>Nama usaha (kop cetakan)</span><input name="nama" value="' + esc(S.usaha.nama_usaha) + '" required></label><label class="field"><span>Alamat (opsional)</span><input name="alamat" value="' + esc(S.usaha.alamat_usaha) + '"></label>',
      submit: function (fd) { return sb.from('pengaturan').update({ nama_usaha: String(fd.get('nama')).trim(), alamat_usaha: String(fd.get('alamat')).trim() }).eq('id', 1).then(function (r) { if (r.error) throw r.error; toast('Tersimpan'); return muatDasar(); }); } });
  }

  /* ================= EVENT ================= */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) return go(b.dataset.tab);
    if (b.id === 'btn-keluar') { sb.auth.signOut().then(function () { location.reload(); }); return; }
    if (b.id === 'btn-set') return dlgPengaturan();
    var a = b.dataset.a, id = b.dataset.id; if (!a) return;
    var t;
    switch (a) {
      case 'tambah-tukang': dialog({ title: 'Tambah tukang', body: formTukang(), init: autoTarif, submit: simpanTukang(null) }); break;
      case 'edit-tukang': t = tukangById(id); dialog({ title: 'Edit tukang', body: formTukang(t), submit: simpanTukang(t.id) }); break;
      case 'reset-hp':
        if (confirm('Reset HP untuk ' + tukangById(id).nama + '? Tukang bisa masuk lagi dari HP baru.')) sb.from('tukang').update({ perangkat_id: null }).eq('id', id).then(function (r) { if (r.error) throw r.error; toast('HP direset'); go('tukang'); }).catch(fail);
        break;
      case 'hapus-tukang': hapusDenganFallback('tukang', id, 'tukang ' + tukangById(id).nama, true); break;
      case 'tambah-proyek': dialog({ title: 'Tambah proyek', body: '<label class="field"><span>Nama proyek</span><input name="nama" required></label>', submit: simpanProyek(null) }); break;
      case 'edit-proyek': t = S.proyek.filter(function (p) { return String(p.id) === id; })[0]; dialog({ title: 'Edit proyek', body: '<label class="field"><span>Nama proyek</span><input name="nama" value="' + esc(t.nama) + '" required></label>', submit: simpanProyek(t.id) }); break;
      case 'toggle-proyek': t = S.proyek.filter(function (p) { return String(p.id) === id; })[0]; sb.from('proyek').update({ aktif: !t.aktif }).eq('id', id).then(function (r) { if (r.error) throw r.error; go('proyek'); }).catch(fail); break;
      case 'hapus-proyek': t = S.proyek.filter(function (p) { return String(p.id) === id; })[0]; hapusDenganFallback('proyek', id, 'proyek ' + t.nama, true); break;
      case 'tambah-absensi': dialog({ title: 'Tambah absensi', body: formTambah('absensi'), submit: simpanBaru('absensi') }); break;
      case 'tambah-lembur': dialog({ title: 'Tambah / ganti lembur', body: formTambah('lembur'), submit: simpanBaru('lembur') }); break;
      case 'edit-absensi': editAbsensi(b.dataset); break;
      case 'hapus-absensi': if (confirm('Hapus catatan masuk ini?')) sb.from('absensi').delete().eq('id', id).then(function (r) { if (r.error) throw r.error; toast('Dihapus'); go('absensi'); }).catch(fail); break;
      case 'hapus-lembur': if (confirm('Hapus data lembur ini?')) sb.from('lembur').delete().eq('id', id).then(function (r) { if (r.error) throw r.error; toast('Dihapus'); go('lembur'); }).catch(fail); break;
      case 'edit-lembur': dialog({ title: 'Ubah lembur', body: '<label class="field"><span>Jam lembur</span><input name="jam" type="number" min="0.5" max="12" step="0.5" value="' + b.dataset.jam + '" required></label><label class="field"><span>Kegiatan</span><textarea name="kegiatan" rows="2" maxlength="200">' + esc(b.dataset.keg || '') + '</textarea></label>',
        submit: function (fd) { return sb.from('lembur').update({ jam: +fd.get('jam'), kegiatan: String(fd.get('kegiatan')).trim() }).eq('id', id).then(function (r) { if (r.error) throw r.error; toast('Tersimpan'); go('lembur'); }); } }); break;
      case 'pilih-per': S.g = { dari: b.dataset.d, sampai: b.dataset.s, bayar: b.dataset.b, manual: false }; go('gaji'); break;
      case 'hitung': b.disabled = true; sb.rpc('admin_buat_slip', { p_mulai: S.g.dari, p_selesai: S.g.sampai, p_bayar: S.g.bayar }).then(function (r) { ok(r); S.g.manual = false; toast('Slip dihitung'); go('gaji'); }).catch(function (x) { b.disabled = false; fail(x); }); break;
      case 'hapus-periode': if (confirm('Hapus periode ini beserta slipnya? Data absensi dan lembur tidak terhapus.')) sb.from('periode_gaji').delete().eq('id', id).then(function (r) { if (r.error) throw r.error; toast('Periode dihapus'); go('gaji'); }).catch(fail); break;
      case 'finalkan': if (confirm('Finalkan periode ini? Absensi dan lembur di periode ini akan terkunci.')) sb.rpc('admin_status_periode', { p_id: +id, p_status: 'final' }).then(function (r) { ok(r); toast('Periode final'); go('gaji'); }).catch(fail); break;
      case 'buka': if (confirm('Buka kembali periode ini untuk diedit?')) sb.rpc('admin_status_periode', { p_id: +id, p_status: 'terbuka' }).then(function (r) { ok(r); go('gaji'); }).catch(fail); break;
      case 'edit-slip':
        t = S.slipCache.slips.filter(function (s) { return String(s.id) === id; })[0];
        dialog({ title: 'Bonus / potongan — ' + t.nama_tukang, body: '<label class="field"><span>Bonus (Rp)</span><input name="bonus" type="number" min="0" step="1000" value="' + t.bonus + '"></label><label class="field"><span>Potongan (Rp)</span><input name="pot" type="number" min="0" step="1000" value="' + t.potongan + '"></label><label class="field"><span>Catatan (tampil di slip)</span><input name="cat" value="' + esc(t.catatan) + '" placeholder="contoh: kasbon"></label>',
          submit: function (fd) { return sb.rpc('admin_ubah_slip', { p_id: +id, p_bonus: +fd.get('bonus') || 0, p_potongan: +fd.get('pot') || 0, p_catatan: String(fd.get('cat')).trim() }).then(function (r) { ok(r); toast('Tersimpan'); go('gaji'); }); } });
        break;
      case 'cetak-slip': t = S.slipCache.slips.filter(function (s) { return String(s.id) === id; })[0]; cetak(slipHtml(t, S.slipCache), false); break;
      case 'cetak-semua': cetak(S.slipCache.slips.map(function (s) { return slipHtml(s, S.slipCache); }).join(''), false); break;
      case 'cetak-rekap': {
        var c = S.slipCache, tot = 0;
        cetak(kop('REKAP GAJI', 'Periode ' + fmtL(c.per.tanggal_mulai) + ' – ' + fmtL(c.per.tanggal_selesai) + ' · Dibayar ' + fmtL(c.per.tanggal_bayar)) +
          '<table style="width:100%"><thead><tr><th>No</th><th>Nama</th><th>Jabatan</th><th>Hari</th><th>Lembur (jam)</th><th>Upah pokok</th><th>Upah lembur</th><th>Bonus</th><th>Potongan</th><th>Total</th><th>TTD</th></tr></thead><tbody>' +
          c.slips.map(function (s, i) { tot += +s.total_dibayar; return '<tr><td>' + (i + 1) + '</td><td>' + esc(s.nama_tukang) + '</td><td>' + esc(s.jabatan) + '</td><td>' + s.jumlah_hari + '</td><td>' + jam(s.jam_lembur) + '</td><td align="right">' + rp(s.upah_pokok) + '</td><td align="right">' + rp(s.upah_lembur) + '</td><td align="right">' + rp(s.bonus) + '</td><td align="right">' + rp(s.potongan) + '</td><td align="right"><b>' + rp(s.total_dibayar) + '</b></td><td style="width:70px"></td></tr>'; }).join('') +
          '<tr><td colspan="9" align="right"><b>TOTAL</b></td><td align="right"><b>' + rp(tot) + '</b></td><td></td></tr></tbody></table>', true);
        break;
      }
      case 'rekap-hitung':
        S.rk.dari = $('#r-dari').value || S.rk.dari; S.rk.sampai = $('#r-sampai').value || S.rk.sampai; S.rk.q = $('#r-q').value; S.rk.ran = true; hitungRekap(); break;
      case 'pj-pilih': { var w = b.closest('.pj'); w.querySelector('.pj-q').value = b.dataset.nama; w.querySelector('[name=proyek]').value = b.dataset.id; pjRender(w, false); break; }
      case 'rekap-pilih': $('#r-q').value = b.dataset.nama; renderSugg(false); break;
      case 'rekap-detail': S.rk.q = b.dataset.nama; $('#r-q').value = b.dataset.nama; hitungRekap(); window.scrollTo(0, 0); break;
      case 'cetak-rekap-proyek': if (S.rekapHtml) cetak(S.rekapHtml, false); break;
      case 'cetak-laporan': if (S.laporanHtml) cetak(S.laporanHtml, true); break;
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'r-q') { e.preventDefault(); renderSugg(false); var t = document.querySelector('[data-a=rekap-hitung]'); if (t) t.click(); }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'r-q') renderSugg(true);
    if (e.target.classList && e.target.classList.contains('pj-q')) {
      var w = e.target.closest('.pj'), v = e.target.value.trim().toLowerCase();
      var cocok = (S.pjList || []).filter(function (p) { return p.nama.toLowerCase() === v; })[0];
      w.querySelector('[name=proyek]').value = cocok ? cocok.id : '';
      pjRender(w, true);
    }
  });
  document.addEventListener('focusin', function (e) {
    if (e.target.id === 'r-q') renderSugg(true);
    if (e.target.classList && e.target.classList.contains('pj-q')) { e.target.select(); pjRender(e.target.closest('.pj'), true, true); }
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('#r-sugg') && e.target.id !== 'r-q') renderSugg(false);
    if (!e.target.closest('.pj')) document.querySelectorAll('.pj').forEach(function (w) { pjRender(w, false); });
  });
  document.addEventListener('change', function (e) {
    var id = e.target.id;
    if (/^f-(dari|sampai|tukang|proyek)$/.test(id)) { bacaFilter(); go(S.tab); }
    if (/^g-(dari|sampai|bayar)$/.test(id) && e.target.value) {
      var g = S.g, v = e.target.value;
      if (id === 'g-dari') { g.dari = v; if (g.sampai < v) g.sampai = v; }
      if (id === 'g-sampai') g.sampai = v;
      if (id === 'g-bayar') { g.bayar = v; g.manual = true; }
      else if (!g.manual) g.bayar = jumatSetelah(g.sampai);
      go('gaji');
    }
  });
  function autoTarif(f) {
    var g = f.querySelector('[name=gaji]'), t = f.querySelector('[name=tarif]'), manual = false;
    t.addEventListener('input', function () { manual = true; });
    g.addEventListener('input', function () { if (!manual) t.value = g.value ? Math.round(+g.value / 8 / 500) * 500 : ''; });
  }

  /* muat ulang otomatis tiap 30 detik (hanya halaman data, dan saat tidak sedang mengetik) */
  setInterval(function () {
    var el = document.activeElement, mengetik = el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
    if (document.visibilityState !== 'visible' || !sb || $('#v-app').classList.contains('hidden')) return;
    if (!$('#dialog').classList.contains('hidden') || mengetik) return;
    if (['absensi', 'lembur', 'laporan', 'gaji'].indexOf(S.tab) >= 0) go(S.tab, true);
  }, 30000);

  /* ================= login ================= */
  function show(v) { $('#v-login').classList.toggle('hidden', v !== 'login'); $('#v-app').classList.toggle('hidden', v !== 'app'); }
  function mulaiApp() {
    sb.from('admin').select('id,nama').maybeSingle().then(function (r) {
      var a = r.data;
      if (!a) { return sb.auth.signOut().then(function () { show('login'); var er = $('#login-err'); er.textContent = 'Akun ini bukan admin. Daftarkan di tabel admin (lihat panduan).'; er.classList.remove('hidden'); }); }
      show('app'); S.f = defaultFilter(); go('tukang');
    }).catch(fail);
  }
  $('#f-login').addEventListener('submit', function (e) {
    e.preventDefault(); var btn = $('#btn-login'), er = $('#login-err'); er.classList.add('hidden'); btn.disabled = true;
    sb.auth.signInWithPassword({ email: $('#in-email').value.trim(), password: $('#in-pass').value }).then(function (r) {
      btn.disabled = false;
      if (r.error) { er.textContent = 'Email atau password salah'; er.classList.remove('hidden'); return; }
      mulaiApp();
    });
  });
  if (!C || /PASTE_/.test(C.SUPABASE_URL)) { show('login'); $('#login-err').textContent = 'Aplikasi belum dikonfigurasi (js/config.js)'; $('#login-err').classList.remove('hidden'); return; }
  sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
  sb.auth.getSession().then(function (r) { if (r.data && r.data.session) mulaiApp(); else show('login'); });
})();
