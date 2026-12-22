/**
 * ZEYA SKINCARE — Accessible Contact Form Validation
 * Validates required fields, email formatting, and displays honest local feedback
 * without pretending to send messages when no backend service is connected.
 */
(function () {
  'use strict';

  const form = document.getElementById('contact-form');
  if (!form) return;

  const fields = {
    name: {
      input: document.getElementById('contact-name'),
      error: document.getElementById('error-name'),
      validate: (val) => {
        if (!val.trim()) return 'Please enter your full name.';
        if (val.trim().length < 2) return 'Please enter at least 2 characters for your name.';
        return '';
      }
    },
    email: {
      input: document.getElementById('contact-email'),
      error: document.getElementById('error-email'),
      validate: (val) => {
        const trimmed = val.trim();
        if (!trimmed) return 'Please enter your email address.';
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
        if (!emailRegex.test(trimmed)) return 'Please provide a valid email format (e.g., name@domain.com).';
        return '';
      }
    },
    subject: {
      input: document.getElementById('contact-subject'),
      error: document.getElementById('error-subject'),
      validate: (val) => {
        if (!val.trim()) return 'Please enter a subject or select a consultation topic.';
        if (val.trim().length < 3) return 'Please provide a descriptive subject.';
        return '';
      }
    },
    message: {
      input: document.getElementById('contact-message'),
      error: document.getElementById('error-message'),
      validate: (val) => {
        const trimmed = val.trim();
        if (!trimmed) return 'Please share your skincare question or consultation details.';
        if (trimmed.length < 15) return 'Please include at least 15 characters so our specialists can assist you.';
        return '';
      }
    }
  };

  const statusBanner = document.getElementById('contact-form-status');

  // Pre-fill subject if linked from Services page (?service=...)
  const params = new URLSearchParams(window.location.search);
  const serviceParam = params.get('service');
  if (serviceParam && fields.subject.input && !fields.subject.input.value) {
    fields.subject.input.value = 'Inquiry: ' + serviceParam;
  }

  function validateSingle(key) {
    const field = fields[key];
    if (!field || !field.input || !field.error) return true;

    const message = field.validate(field.input.value);
    if (message) {
      field.input.setAttribute('aria-invalid', 'true');
      field.error.textContent = message;
      return false;
    }

    field.input.setAttribute('aria-invalid', 'false');
    field.error.textContent = '';
    return true;
  }

  Object.keys(fields).forEach((key) => {
    const field = fields[key];
    if (!field.input) return;

    let touched = false;
    field.input.addEventListener('blur', () => {
      touched = true;
      validateSingle(key);
    });

    field.input.addEventListener('input', () => {
      if (touched || field.input.getAttribute('aria-invalid') === 'true') {
        validateSingle(key);
      }
    });
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    if (statusBanner) {
      statusBanner.classList.remove('form-feedback--error', 'form-feedback--success', 'is-visible');
      statusBanner.textContent = '';
    }

    let firstInvalidInput = null;
    let allValid = true;

    Object.keys(fields).forEach((key) => {
      const valid = validateSingle(key);
      if (!valid) {
        allValid = false;
        if (!firstInvalidInput) {
          firstInvalidInput = fields[key].input;
        }
      }
    });

    if (!allValid) {
      if (statusBanner) {
        statusBanner.textContent = 'Please review the highlighted fields before continuing.';
        statusBanner.classList.add('form-feedback--error', 'is-visible');
      }
      if (firstInvalidInput) {
        firstInvalidInput.focus();
      }
      return;
    }

    const senderName = fields.name.input.value.trim();
    const senderSubject = fields.subject.input.value.trim();

    if (statusBanner) {
      statusBanner.innerHTML =
        '<strong>Form validated for ' +
        escapeHtml(senderName) +
        '.</strong> Your inquiry regarding <em>' +
        escapeHtml(senderSubject) +
        '</em> is complete and ready. Because this website runs without a connected backend mail service, no email has been sent automatically—please contact <strong>concierge@zeyaskincare.com</strong> directly to submit.';
      statusBanner.classList.add('form-feedback--success', 'is-visible');
    }

    form.reset();
    Object.keys(fields).forEach((key) => {
      if (fields[key].input) {
        fields[key].input.setAttribute('aria-invalid', 'false');
      }
      if (fields[key].error) {
        fields[key].error.textContent = '';
      }
    });
  });

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
})();
