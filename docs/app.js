// ===============================
// CONFIGURACIÓN GENERAL
// ===============================

const serviceOptions = {
  ciudad: {
    label: 'Dentro de la ciudad',
    adjustment: 0
  },

  fuera: {
    label: 'Fuera de la ciudad',
    adjustment: 0.05
  },

  establecimiento: {
    label: 'Dentro del establecimiento',
    adjustment: -0.05
  }
};

const precioPorDia = 35000;

const formatCurrency = (value) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(value);
};

// Genera un ID de cliente
const generateClientId = () => {
  const number = Math.floor(100000 + Math.random() * 900000);
  return `ALQ-${number}`;
};

// ===============================
// REFERENCIAS DEL DOM
// ===============================

const formSection = document.getElementById('form-section');
const invoiceSection = document.getElementById('invoice-section');
const errorBox = document.getElementById('error-box');
const quoteForm = document.getElementById('quote-form');

// ===============================
// VALIDACIÓN Y COTIZACIÓN
// ===============================

quoteForm.addEventListener('submit', (event) => {
  event.preventDefault();

  const form = {
    nombre: document.getElementById('nombre').value,
    telefono: document.getElementById('telefono').value,
    correo: document.getElementById('correo').value,
    equipos: document.getElementById('equipos').value,
    dias: document.getElementById('dias').value,
    adicionales: document.getElementById('adicionales').value || '0',
    tipo: document.getElementById('tipo').value
  };

  const errors = [];

  // -------------------------------
  // DATOS DEL CLIENTE
  // -------------------------------

  const nombre = (form.nombre || '').trim();

  if (!nombre) {
    errors.push('El nombre del cliente es obligatorio.');
  } else if (!/^[A-Za-zÁÉÍÓÚáéíóúÑñ ]+$/.test(nombre)) {
    errors.push('El nombre solo debe contener letras y espacios.');
  }

  const telefono = (form.telefono || '').trim();

  if (!/^\d{10}$/.test(telefono)) {
    errors.push(
      'El teléfono debe contener exactamente 10 números.'
    );
  }

  const correo = (form.correo || '').trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    errors.push('El correo electrónico no tiene un formato válido.');
  }

  // -------------------------------
  // EQUIPOS
  // -------------------------------

  const equipos = Number(form.equipos);

  if (!Number.isInteger(equipos) || equipos < 2) {
    errors.push(
      'La cantidad de equipos debe ser un número entero de mínimo 2 equipos.'
    );
  }

  // -------------------------------
  // DÍAS INICIALES
  // -------------------------------

  const dias = Number(form.dias);

  if (!Number.isInteger(dias) || dias < 1) {
    errors.push(
      'Los días iniciales deben ser un número entero mayor o igual a 1.'
    );
  }

  // -------------------------------
  // DÍAS ADICIONALES
  // -------------------------------

  const adicionales = Number(form.adicionales || 0);

  if (!Number.isInteger(adicionales) || adicionales < 0) {
    errors.push(
      'Los días adicionales deben ser un número entero igual o mayor a 0.'
    );
  }

  // -------------------------------
  // TIPO DE ALQUILER
  // -------------------------------

  const tipo = form.tipo || '';

  if (!serviceOptions[tipo]) {
    errors.push('Debe seleccionar un tipo de alquiler válido.');
  }

  // -------------------------------
  // SI HAY ERRORES
  // -------------------------------

  if (errors.length > 0) {
    errorBox.innerHTML =
      '<strong>Se encontraron los siguientes errores:</strong>';

    const list = document.createElement('ul');

    errors.forEach((error) => {
      const item = document.createElement('li');
      item.textContent = error;
      list.appendChild(item);
    });

    errorBox.appendChild(list);
    errorBox.style.display = '';

    window.scrollTo({ top: 0, behavior: 'smooth' });

    return;
  }

  errorBox.style.display = 'none';

  // ===============================
  // CÁLCULOS
  // ===============================

  // Valor del alquiler inicial
  const valorInicial = equipos * dias * precioPorDia;

  // Valor correspondiente a días adicionales
  const valorAdicionales = equipos * adicionales * precioPorDia;

  // Descuento por días adicionales
  // 2% por día adicional, máximo 10%
  const porcentajeDescuentoAdicional = Math.min(
    adicionales * 0.02,
    0.10
  );

  const descuentoAdicional =
    valorAdicionales * porcentajeDescuentoAdicional;

  // Valor de días adicionales después del descuento
  const totalAdicionales =
    valorAdicionales - descuentoAdicional;

  // Subtotal antes de modalidad
  const subtotal = valorInicial + totalAdicionales;

  // Ajuste por modalidad
  const service = serviceOptions[tipo];

  const ajusteServicio = subtotal * service.adjustment;

  // Total final
  const total = subtotal + ajusteServicio;

  // ===============================
  // TEXTOS DE DESCUENTOS
  // ===============================

  let serviceLabel = '';
  let serviceValue = 0;

  if (service.adjustment > 0) {
    serviceLabel = 'Incremento del 5% por servicio de domicilio';
    serviceValue = ajusteServicio;
  } else if (service.adjustment < 0) {
    serviceLabel = 'Descuento del 5% por servicio dentro del establecimiento';
    serviceValue = Math.abs(ajusteServicio);
  } else {
    serviceLabel = 'Sin descuento ni incremento por modalidad';
    serviceValue = 0;
  }

  // Porcentaje de descuento redondeado para mostrar
  const porcentajeMostrar =
    Math.round(porcentajeDescuentoAdicional * 100 * 100) / 100;

  // ===============================
  // CREAR FACTURA
  // ===============================

  const invoice = {
    idCliente: generateClientId(),
    nombre,
    telefono,
    correo,

    tipoServicio: service.label,

    equipos,
    dias,
    diasAdicionales: adicionales,

    precioPorDia: formatCurrency(precioPorDia),

    valorInicial: formatCurrency(valorInicial),

    valorAdicionales: formatCurrency(valorAdicionales),

    porcentajeDescuentoAdicional: porcentajeMostrar,

    descuentoAdicional:
      formatCurrency(descuentoAdicional),

    totalAdicionales:
      formatCurrency(totalAdicionales),

    subtotal:
      formatCurrency(subtotal),

    serviceLabel,

    serviceValue:
      formatCurrency(serviceValue),

    total:
      formatCurrency(total)
  };

  renderInvoice(invoice);
});

// ===============================
// RENDERIZAR FACTURA
// ===============================

function renderInvoice(invoice) {
  const details = [
    ['Nombre del cliente', invoice.nombre],
    ['Teléfono', invoice.telefono],
    ['Correo electrónico', invoice.correo],
    ['Tipo de alquiler', invoice.tipoServicio],
    ['Cantidad de equipos', String(invoice.equipos)],
    ['Días iniciales', String(invoice.dias)],
    ['Días adicionales', String(invoice.diasAdicionales)],
    ['Precio por equipo/día', invoice.precioPorDia]
  ];

  const summary = [
    ['Valor alquiler inicial', invoice.valorInicial, ''],
    ['Valor días adicionales', invoice.valorAdicionales, ''],
    [
      `Descuento días adicionales (${invoice.porcentajeDescuentoAdicional}%)`,
      `- ${invoice.descuentoAdicional}`,
      'discount'
    ],
    ['Días adicionales después del descuento', invoice.totalAdicionales, ''],
    ['Subtotal', invoice.subtotal, ''],
    [invoice.serviceLabel, invoice.serviceValue, 'adjustment'],
    ['TOTAL A PAGAR', invoice.total, 'total']
  ];

  document.getElementById('inv-id').textContent = invoice.idCliente;

  document.getElementById('inv-details').innerHTML = details
    .map(([label, value]) => `
      <div class="detail-row">
        <span>${label}</span>
        <strong></strong>
      </div>
    `).join('');

  const detailRows =
    document.querySelectorAll('#inv-details .detail-row');

  detailRows.forEach((row, index) => {
    row.querySelector('strong').textContent = details[index][1];
  });

  document.getElementById('inv-summary').innerHTML = summary
    .map(([label, , cssClass]) => `
      <div class="summary-row ${cssClass}">
        <span></span>
        <strong></strong>
      </div>
    `).join('');

  const summaryRows =
    document.querySelectorAll('#inv-summary .summary-row');

  summaryRows.forEach((row, index) => {
    row.querySelector('span').textContent = summary[index][0];
    row.querySelector('strong').textContent = summary[index][1];
  });

  // Enlace para enviar la factura por correo
  const mailBody = [
    `Factura de alquiler - ALQUIPC`,
    ``,
    `ID del cliente: ${invoice.idCliente}`,
    `Cliente: ${invoice.nombre}`,
    `Teléfono: ${invoice.telefono}`,
    `Correo: ${invoice.correo}`,
    `Tipo de alquiler: ${invoice.tipoServicio}`,
    ``,
    `Cantidad de equipos: ${invoice.equipos}`,
    `Días iniciales: ${invoice.dias}`,
    `Días adicionales: ${invoice.diasAdicionales}`,
    ``,
    `Valor inicial: ${invoice.valorInicial}`,
    `Valor días adicionales: ${invoice.valorAdicionales}`,
    `Descuento por días adicionales: - ${invoice.descuentoAdicional}`,
    `${invoice.serviceLabel}: ${invoice.serviceValue}`,
    ``,
    `Total a pagar: ${invoice.total}`,
    ``,
    `Gracias por utilizar los servicios de ALQUIPC.`
  ].join('\n');

  const emailButton = document.getElementById('email-button');

  emailButton.href =
    `mailto:${invoice.correo}` +
    `?subject=${encodeURIComponent(`Factura ALQUIPC - ${invoice.idCliente}`)}` +
    `&body=${encodeURIComponent(mailBody)}`;

  formSection.style.display = 'none';
  invoiceSection.style.display = '';
  window.scrollTo({ top: 0 });
}

// ===============================
// NUEVA FACTURA
// ===============================

document
  .getElementById('new-invoice-button')
  .addEventListener('click', (event) => {
    event.preventDefault();

    quoteForm.reset();
    errorBox.style.display = 'none';

    invoiceSection.style.display = 'none';
    formSection.style.display = '';
    window.scrollTo({ top: 0 });
  });
