// Urbakasa · Estados, indicadores y alertas de los embajadores (2 dic 2026).
// Lo usan el panel de administración (pestaña Embajadores) y el panel de cada embajador.
(function(){
  const ESTADOS = [
    ['por_contactar', 'Por contactar', '#B9B4A9'],
    ['contacto',      'Contactado',    '#7FA8D9'],
    ['seguimiento',   'Seguimiento',   '#C9A84C'],
    ['venta',         'Venta',         '#8FBF8F'],
    ['fuera',         'No interesa',   '#D9826B']
  ];
  const ALERTA_CONTACTO_DIAS = 2, ALERTA_NOTA_DIAS = 7, AVISO_VENCE_DIAS = 5;
  const esc = s => String(s===null||s===undefined?'':s).replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const hoy = () => { const d = new Date(); d.setHours(12,0,0,0); return d; };
  const dia = f => { if(!f) return null; const d = new Date(String(f).slice(0,10)+'T12:00:00'); return isNaN(d) ? null : d; };
  const diasDesde = f => { const d = dia(f); return d ? Math.round((hoy()-d)/86400000) : null; };

  function estadoLabel(e){ const x = ESTADOS.find(s=>s[0]===e); return x ? x[1] : (e||'—'); }
  function estadoColor(e){ const x = ESTADOS.find(s=>s[0]===e); return x ? x[2] : '#B9B4A9'; }
  function estadoSelect(c, onchange){
    return '<select onchange="'+onchange+'" style="width:auto;padding:3px 6px;font-size:12px;border-left:4px solid '+estadoColor(c.estado)+';">'+
      ESTADOS.map(s=>'<option value="'+s[0]+'"'+(s[0]===c.estado?' selected':'')+'>'+s[1]+'</option>').join('')+'</select>';
  }
  function estadoChip(e){
    return '<span style="display:inline-block;font-size:10.5px;letter-spacing:.05em;text-transform:uppercase;padding:2px 7px;border-radius:3px;background:'+estadoColor(e)+'22;color:'+estadoColor(e)+';border:1px solid '+estadoColor(e)+'55;">'+esc(estadoLabel(e))+'</span>';
  }
  // Notas del embajador del contacto (sin las de administración)
  function ultimaNotaPropia(c){
    const ns = (Array.isArray(c.comentarios_log) ? c.comentarios_log : []).filter(n=>n.autor && n.autor===c.created_by);
    return ns.length ? ns[ns.length-1] : null;
  }
  function esPropio(c){
    if(c.ficha_id) return false; // ficha del Generador asignada por Jorge (16 dic 2026)
    if(!c.terreno_id) return true; // prospecto que el embajador dio de alta
    const n = (c.comentarios_log||[])[0];
    return !!(n && /^Registrado con tu enlace personal/.test(n.texto||''));
  }
  // Recordatorios del mensaje 2 (días 10 y 25): al enviarlos se agrega una nota, y con ella la alerta se apaga en cualquier equipo
  const NOTA_D10 = 'Recordatorio del día 10 enviado.', NOTA_VENCE = 'Recordatorio de vencimiento enviado.';
  const tieneNota = (c, txt)=>(Array.isArray(c.comentarios_log) ? c.comentarios_log : []).some(n=>String(n.texto||'').indexOf(txt)===0);
  function diasDesdeEmision(c){ const v = dia(c.apto_vence); if(!v) return null; return 30 - Math.round((v-hoy())/86400000); }
  function alertasDe(c){
    const a = [];
    if(c.estado==='por_contactar'){
      const d = diasDesde(c.asignado_at || c.fecha);
      if(d!==null && d > ALERTA_CONTACTO_DIAS) a.push({ tipo:'contactar', txt:'sin contactar hace '+d+' días' });
      else a.push({ tipo:'nuevo', txt:'nuevo prospecto: atiéndelo hoy' });
    }
    // fecha de cierre tentativa vencida (14 dic 2026)
    if(c.estado!=='venta' && c.estado!=='fuera' && c.fecha_cierre_tentativa){
      const fc = dia(c.fecha_cierre_tentativa);
      if(fc && fc < hoy()) a.push({ tipo:'cierre', txt:'el cierre era el '+fechaLarga(c.fecha_cierre_tentativa)+': actualiza la fecha' });
    }
    if(c.estado==='contacto' || c.estado==='seguimiento'){
      const n = ultimaNotaPropia(c), d = diasDesde(n ? n.fecha : (c.asignado_at || c.fecha));
      if(c.estado==='seguimiento' && d!==null && d > ALERTA_NOTA_DIAS) a.push({ tipo:'nota', txt:'sin nota hace '+d+' días' });
      const v = dia(c.apto_vence);
      if(v){
        const r = Math.round((v-hoy())/86400000), de = diasDesdeEmision(c);
        if(r>=0 && r<=AVISO_VENCE_DIAS){ if(!tieneNota(c, NOTA_VENCE)) a.push({ tipo:'vence', txt:'el análisis vence en '+r+' día'+(r===1?'':'s') }); }
        else if(r > AVISO_VENCE_DIAS && de!==null && de >= 10 && !tieneNota(c, NOTA_D10)) a.push({ tipo:'d10', txt:'van '+de+' días desde el análisis: manda el recordatorio' });
      }
    }
    return a;
  }
  function kpis(lista){
    const k = { recibidos:0, propios:0, total:lista.length, por_contactar:0, contacto:0, seguimiento:0, venta:0, fuera:0, monto:0, alertas:{ contactar:0, nota:0, vence:0, d10:0, nuevo:0, cierre:0 } };
    lista.forEach(c=>{
      if(esPropio(c)) k.propios++; else k.recibidos++;
      if(k[c.estado]!==undefined) k[c.estado]++; else k.contacto++;
      if(c.estado==='venta') k.monto += Number(c.monto||0);
      alertasDe(c).forEach(x=>k.alertas[x.tipo]++);
    });
    k.tasaContacto = k.total ? Math.round((k.total - k.por_contactar)/k.total*100) : 0;
    k.tasaCierre = k.total ? Math.round(k.venta/k.total*100) : 0;
    return k;
  }
  const fmtMx = n => '$'+Math.round(n).toLocaleString('es-MX');
  // Franja de indicadores. onclick(filtro) opcional: filtra la tabla por estado o alerta.
  function kpisHTML(k, onclickFn){
    const cel = (lbl, val, filtro, color, extra) => '<div class="kpi"'+(onclickFn && filtro ? ' onclick="'+onclickFn+'(\''+filtro+'\')" style="cursor:pointer;"' : '')+'>'+
      '<p class="stat-label"'+(color?' style="color:'+color+'"':'')+'>'+lbl+'</p><p class="stat-val">'+val+'</p>'+(extra?'<p class="kpi-sub">'+extra+'</p>':'')+'</div>';
    return '<div class="kpis">'+
      cel('Recibidos', k.recibidos, 'todos', '', 'asignados por Urbakasa')+
      cel('Propios', k.propios, 'propios', '', 'por tu enlace o tu alta')+
      cel('Por contactar', k.por_contactar, 'por_contactar', estadoColor('por_contactar'))+
      cel('Contactados', k.contacto, 'contacto', estadoColor('contacto'))+
      cel('Seguimiento', k.seguimiento, 'seguimiento', estadoColor('seguimiento'))+
      cel('Ventas', k.venta, 'venta', estadoColor('venta'), k.monto ? fmtMx(k.monto) : '')+
      cel('No interesa', k.fuera, 'fuera', estadoColor('fuera'))+
      '</div>'+
      '<p class="kpi-tasas">Tasa de contacto <strong>'+k.tasaContacto+'%</strong> · Tasa de cierre <strong>'+k.tasaCierre+'%</strong></p>'+
      ((k.alertas.contactar || k.alertas.nota || k.alertas.vence || k.alertas.d10 || k.alertas.nuevo || k.alertas.cierre) ? '<p class="kpi-alertas">'+[
        k.alertas.nuevo ? '<span'+(onclickFn?' onclick="'+onclickFn+'(\'a-nuevo\')"':'')+'>🆕 '+k.alertas.nuevo+' nuevo'+(k.alertas.nuevo===1?'':'s')+' por contactar</span>' : '',
        k.alertas.cierre ? '<span'+(onclickFn?' onclick="'+onclickFn+'(\'a-cierre\')"':'')+'>📅 '+k.alertas.cierre+' con la fecha de cierre vencida</span>' : '',
        k.alertas.contactar ? '<span'+(onclickFn?' onclick="'+onclickFn+'(\'a-contactar\')"':'')+'>⚠ '+k.alertas.contactar+' sin contactar hace más de '+ALERTA_CONTACTO_DIAS+' días</span>' : '',
        k.alertas.nota ? '<span'+(onclickFn?' onclick="'+onclickFn+'(\'a-nota\')"':'')+'>⚠ '+k.alertas.nota+' en seguimiento sin nota hace más de '+ALERTA_NOTA_DIAS+' días</span>' : '',
        k.alertas.d10 ? '<span'+(onclickFn?' onclick="'+onclickFn+'(\'a-d10\')"':'')+'>🔔 '+k.alertas.d10+' con 10 días o más desde el análisis: manda el recordatorio</span>' : '',
        k.alertas.vence ? '<span'+(onclickFn?' onclick="'+onclickFn+'(\'a-vence\')"':'')+'>⏳ '+k.alertas.vence+' con el análisis por vencer: manda el recordatorio</span>' : ''
      ].filter(Boolean).join('')+'</p>' : '');
  }
  function filtra(lista, f){
    if(!f || f==='todos') return lista;
    if(f==='propios') return lista.filter(esPropio);
    if(f.startsWith('a-')){ const t = f.slice(2); return lista.filter(c=>alertasDe(c).some(a=>a.tipo===t)); }
    return lista.filter(c=>c.estado===f);
  }
  // Recordatorio antes de que venza el Terreno apto (texto aprobado el 2 dic 2026)
  function fechaLarga(f){ const d = dia(f); return d ? d.getDate()+' de '+['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][d.getMonth()] : ''; }
  function saludoDe(c){
    const base = String(c.nombre||'').split(' · terreno')[0];
    const m = base.match(/\(([^)]+)\)/), n = (m ? m[1] : base).trim().split(/\s+/)[0] || '';
    return n ? n.charAt(0).toUpperCase()+n.slice(1).toLowerCase() : '';
  }
  function mensajeVence(c){
    const nom = saludoDe(c), as = esAsesor(c);
    const lugar = c.terreno_municipio ? ' en '+c.terreno_municipio : '';
    return ['Qué tal' + (nom ? ', '+nom : '') + '. ¿Cómo estás?', '',
      as ? 'Te escribo porque el análisis del terreno de tu cliente'+lugar+' está vigente hasta el '+fechaLarga(c.apto_vence)+'. Si a tu cliente le interesa avanzar con el Dictamen de Viabilidad Territorial, es buen momento para hacerlo con la información que ya revisamos.'
         : 'Te escribo porque el análisis de tu terreno'+lugar+' está vigente hasta el '+fechaLarga(c.apto_vence)+'. Si te interesa avanzar con el Dictamen de Viabilidad Territorial, es buen momento para hacerlo con la información que ya revisamos.', '',
      '¿Te comparto la lista de documentos necesarios para trabajarlo?'].join('\n');
  }
  function esAsesor(c){ return c.terreno_rol==='asesor' || c.terreno_rol==='corredor' || /Asesor|Corredor/.test(c.tipo||''); }
  // Cuando acepta el Dictamen: mensaje que acompaña al PDF de Documentos y Pago (texto aprobado el 3 dic 2026)
  function mensajeDocsPago(c, correo){
    const nom = saludoDe(c), as = esAsesor(c), lugar = c.terreno_municipio ? ' en '+c.terreno_municipio : '';
    const via = correo ? 'por aquí o al correo '+correo : 'por aquí';
    return as ? ['Gracias' + (nom ? ', '+nom : '') + '. Qué gusto que avancemos con el Dictamen de Viabilidad Territorial del terreno de tu cliente'+lugar+'.', '',
        'Te comparto el documento con lo necesario para iniciar, para que lo revises con tu cliente:',
        '• Los documentos del terreno', '• Los datos para el contrato, que se firma de forma electrónica', '• Los datos para el pago', '',
        'Pueden enviarme la información '+via+' conforme la tengan, junto con el comprobante de pago. En cuanto tengamos el contrato firmado, el pago y los documentos, el Dictamen queda listo en 5 días hábiles.', '',
        'Cualquier pregunta, estoy a la orden.'].join('\n')
      : ['Gracias' + (nom ? ', '+nom : '') + '. Qué gusto que avancemos con el Dictamen de Viabilidad Territorial de tu terreno'+lugar+'.', '',
        'Te comparto el documento con lo necesario para iniciar:',
        '• Los documentos del terreno', '• Los datos para tu contrato, que firmas de forma electrónica', '• Los datos para el pago', '',
        'Puedes enviarme la información '+via+' conforme la tengas, junto con tu comprobante de pago. En cuanto tengamos tu contrato firmado, tu pago y tus documentos, el Dictamen queda listo en 5 días hábiles.', '',
        'Cualquier pregunta, estoy a la orden.'].join('\n');
  }
  // Material fijo para embajadores (carpeta privada «material-embajadores»): ruta, nombre del archivo que recibe el prospecto y etiqueta
  const MATERIAL = [
    { path:'presentacion-propietarios.pdf', nombre:'Urbakasa_DVT_Propietarios.pdf', label:'Presentación para propietarios' },
    { path:'presentacion-asesores.pdf',     nombre:'Urbakasa_DVT_Asesores.pdf',     label:'Presentación para asesores' },
    { path:'documentos-y-pago.pdf',         nombre:'Urbakasa_DVT_Documentos_y_Pago.pdf', label:'Documentos y Pago' },
    { path:'dvt-muestra.pdf',               nombre:'Urbakasa_DVT_Muestra.pdf',      label:'Dictamen de muestra' }
  ];
  // Si pide ver un Dictamen real (3 dic 2026)
  const MENSAJE_MUESTRA = 'Te comparto un Dictamen de Viabilidad Territorial de muestra para que conozcas su alcance.\n\nCualquier pregunta, estoy a la orden.';
  // Recordatorio del día 10 (texto aprobado el 14 dic 2026)
  function mensajeDia10(c){
    const nom = saludoDe(c), lugar = c.terreno_municipio ? ' en '+c.terreno_municipio : '';
    return esAsesor(c)
      ? 'Hola' + (nom ? ', '+nom : '') + '. ¿Qué preguntas le surgieron a tu cliente con el análisis de su terreno'+lugar+'? ¿Avanzamos con el Dictamen?'
      : 'Hola' + (nom ? ', '+nom : '') + '. ¿Qué preguntas te surgieron con el análisis de tu terreno'+lugar+'? ¿Avanzamos con el Dictamen?';
  }
  // Seguimiento (14 dic 2026): último contacto del embajador, cierre y notas importantes
  function ultimoContacto(c){ const n = ultimaNotaPropia(c); return n ? diasDesde(n.fecha) : null; }
  function cierreInfo(c){
    const fc = dia(c.fecha_cierre_tentativa); if(!fc) return null;
    const r = Math.round((fc-hoy())/86400000);
    return { fecha: fechaLarga(c.fecha_cierre_tentativa), dias: r, nivel: (c.estado==='venta'||c.estado==='fuera') ? '' : (r < 0 ? 'vencido' : (r <= 7 ? 'pronto' : '')) };
  }
  function notasImportantes(c){ return (Array.isArray(c.comentarios_log) ? c.comentarios_log : []).filter(n=>n.importante); }
  function requiereAtencion(c){ return alertasDe(c).length > 0; }
  window.UKEmb = { ESTADOS, estadoLabel, estadoColor, estadoSelect, estadoChip, alertasDe, kpis, kpisHTML, filtra, mensajeVence, mensajeDocsPago, mensajeDia10, ultimoContacto, cierreInfo, notasImportantes, ultimaNotaPropia, requiereAtencion, fechaLarga, NOTA_D10, NOTA_VENCE, esAsesor, MATERIAL, MENSAJE_MUESTRA, esPropio, esc };
})();
