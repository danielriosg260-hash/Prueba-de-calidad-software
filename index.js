const express = require('express');
const path = require('path');
const session = require('express-session');
const nodemailer = require('nodemailer');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3001;

// ===============================
// CONFIGURACIÓN GENERAL
// ===============================

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));

// ===============================
// SESIONES
// ===============================

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'clave-temporal-alquipc',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 1000 * 60 * 60 // 1 hora
    }
  })
);

// ===============================
// OPCIONES DE ALQUILER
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

// ===============================
// CONFIGURACIÓN DEL CORREO
// ===============================

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// ===============================
// FUNCIONES AUXILIARES
// ===============================

const formatCurrency = (value) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(value);
};

const requireLogin = (req, res, next) => {
  if (!req.session.usuario) {
    return res.redirect('/login');
  }

  next();
};

// Genera un ID de cliente
const generateClientId = () => {
  const number = Math.floor(100000 + Math.random() * 900000);
  return `ALQ-${number}`;
};

// ===============================
// LOGIN
// ===============================

app.get('/login', (req, res) => {
  if (req.session.usuario) {
    return res.redirect('/');
  }

  res.render('login', {
    error: null
  });
});

app.post('/login', async (req, res) => {
  const usuario = (req.body.usuario || '').trim();
  const password = req.body.password || '';

  if (!usuario || !password) {
    return res.status(400).render('login', {
      error: 'Debe ingresar usuario y contraseña.'
    });
  }

  const usuarioCorrecto = usuario === process.env.ADMIN_USER;

  let passwordCorrecta = false;

  if (process.env.ADMIN_PASSWORD_HASH) {
    passwordCorrecta = await bcrypt.compare(
      password,
      process.env.ADMIN_PASSWORD_HASH
    );
  }

  if (!usuarioCorrecto || !passwordCorrecta) {
    return res.status(401).render('login', {
      error: 'Usuario o contraseña incorrectos.'
    });
  }

  req.session.usuario = usuario;

  res.redirect('/');
});

// ===============================
// CERRAR SESIÓN
// ===============================

app.get('/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).send('No se pudo cerrar la sesión.');
    }

    res.redirect('/login');
  });
});

// ===============================
// PÁGINA PRINCIPAL
// ===============================

app.get('/', requireLogin, (req, res) => {
  res.render('index', {
    errors: [],
    form: {},
    usuario: req.session.usuario
  });
});

// ===============================
// GENERAR FACTURA
// ===============================

app.post('/cotizar', requireLogin, (req, res) => {
  const form = { ...req.body };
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
    return res.status(400).render('index', {
      errors,
      form,
      usuario: req.session.usuario
    });
  }

  // ===============================
  // CÁLCULOS
  // ===============================

  const precioPorDia = 35000;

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

  // ===============================
  // GENERAR ID CLIENTE
  // ===============================

  const idCliente = generateClientId();

  // ===============================
  // CREAR FACTURA
  // ===============================

  const invoice = {
    idCliente,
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

    porcentajeDescuentoAdicional:
      porcentajeDescuentoAdicional * 100,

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
      formatCurrency(total),

    totalNumerico: total
  };

  // Guardamos la factura en la sesión
  req.session.invoice = invoice;

  res.render('invoice', {
    invoice,
    usuario: req.session.usuario,
    mensaje: null,
    errorCorreo: null
  });
});

// ===============================
// ENVIAR FACTURA POR CORREO
// ===============================

app.post('/enviar-factura', requireLogin, async (req, res) => {
  const invoice = req.session.invoice;

  if (!invoice) {
    return res.redirect('/');
  }

  try {
    const mailOptions = {
      from: `"ALQUIPC - Facturación" <${process.env.EMAIL_USER}>`,
      to: invoice.correo,
      subject: `Factura ALQUIPC - ${invoice.idCliente}`,

      html: `
        <div style="font-family: Arial, sans-serif; max-width: 700px; margin: auto;">

          <h1 style="text-align:center;">ALQUIPC</h1>

          <h2>Factura de alquiler de equipos</h2>

          <hr>

          <p><strong>ID del cliente:</strong> ${invoice.idCliente}</p>

          <p><strong>Cliente:</strong> ${invoice.nombre}</p>

          <p><strong>Teléfono:</strong> ${invoice.telefono}</p>

          <p><strong>Correo:</strong> ${invoice.correo}</p>

          <p><strong>Tipo de alquiler:</strong> ${invoice.tipoServicio}</p>

          <hr>

          <p>
            <strong>Cantidad de equipos:</strong>
            ${invoice.equipos}
          </p>

          <p>
            <strong>Días iniciales:</strong>
            ${invoice.dias}
          </p>

          <p>
            <strong>Días adicionales:</strong>
            ${invoice.diasAdicionales}
          </p>

          <hr>

          <p>
            <strong>Valor inicial:</strong>
            ${invoice.valorInicial}
          </p>

          <p>
            <strong>Valor días adicionales:</strong>
            ${invoice.valorAdicionales}
          </p>

          <p>
            <strong>Descuento por días adicionales:</strong>
            - ${invoice.descuentoAdicional}
          </p>

          <p>
            <strong>${invoice.serviceLabel}:</strong>
            ${invoice.serviceValue}
          </p>

          <hr>

          <h2>
            Total a pagar:
            ${invoice.total}
          </h2>

          <hr>

          <p>
            Gracias por utilizar los servicios de ALQUIPC.
          </p>

        </div>
      `
    };

    await transporter.sendMail(mailOptions);

    res.render('invoice', {
      invoice,
      usuario: req.session.usuario,
      mensaje: `La factura fue enviada correctamente al correo ${invoice.correo}.`,
      errorCorreo: null
    });

  } catch (error) {
    console.error('Error enviando correo:', error);

    res.render('invoice', {
      invoice,
      usuario: req.session.usuario,
      mensaje: null,
      errorCorreo:
        'No fue posible enviar la factura. Verifique la configuración del correo.'
    });
  }
});

// ===============================
// INICIAR SERVIDOR
// ===============================

app.listen(port, () => {
  console.log(
    `Servidor ALQUIPC listo en http://localhost:${port}`
  );
});