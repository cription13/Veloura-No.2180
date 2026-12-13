/*
 * config.js — applies config.json to the invitation page.
 *
 * The configuration is resolved in this order:
 *   1. window.__INVITATION_CONFIG__  — injected into the HTML by server.js
 *   2. GET config.json                — used on a plain static host
 *   3. the markup's own values        — file:// or a missing/invalid config
 *
 * The markup keeps every default value, so a missing config still renders the
 * page exactly as it is. This file contains no invitation data of its own.
 *
 * Bindings used in index.html:
 *   data-cfg-text="path"                    → element.textContent
 *   data-cfg-html="path"                    → element.innerHTML
 *   data-cfg-attr="src:path;href:other"     → attributes
 *   data-cfg-marquee="path"                 → rebuilds <span> items
 *   data-cfg-event="events.0"               → rebuilds an event card body
 *   data-cfg-gallery="gallery"              → rebuilds the gallery grid
 * Paths are dotted, numeric segments index arrays (events.0.title).
 */
(function () {
    'use strict';

    var CONFIG = null;
    var readyResolve;
    var ready = new Promise(function (resolve) { readyResolve = resolve; });
    window.__invitationConfigReady = ready;

    /* ------------------------------------------------------------------ */
    /* helpers                                                             */
    /* ------------------------------------------------------------------ */

    function get(source, path) {
        if (!path) return undefined;
        var parts = String(path).split('.');
        var current = source;
        for (var i = 0; i < parts.length; i++) {
            if (current === null || current === undefined) return undefined;
            current = current[parts[i]];
        }
        return current;
    }

    var AMP = String.fromCharCode(38);

    function escAttr(value) {
        return String(value)
            .replace(/&/g, AMP + 'amp;')
            .replace(/"/g, AMP + 'quot;')
            .replace(/</g, AMP + 'lt;')
            .replace(/>/g, AMP + 'gt;');
    }

    function escText(value) {
        return String(value)
            .replace(/&/g, AMP + 'amp;')
            .replace(/</g, AMP + 'lt;')
            .replace(/>/g, AMP + 'gt;');
    }

    function hexToRgb(hex) {
        var m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || '').trim());
        if (!m) return null;
        return parseInt(m[1], 16) + ',' + parseInt(m[2], 16) + ',' + parseInt(m[3], 16);
    }

    /*
     * Raw value lookup used by the inline page scripts (share links, form
     * labels, invitation id). The value is returned untouched, so a number
     * stays a number.
     */
    window.INVITATION_TEXT = function (path, fallback) {
        var source = CONFIG || window.INVITATION_CONFIG;
        var value = get(source, path);
        if (value === undefined || value === null) return fallback;
        return value;
    };

    /* ------------------------------------------------------------------ */
    /* calendar                                                            */
    /* ------------------------------------------------------------------ */

    /*
     * The Google Calendar link uses urlencoded form semantics: a space becomes
     * "+" and everything outside A-Za-z0-9-_. is percent-encoded.
     */
    function calendarEncode(value) {
        return encodeURIComponent(String(value == null ? '' : value))
            .replace(/[!'()*~]/g, function (c) {
                return '%' + c.charCodeAt(0).toString(16).toUpperCase();
            })
            .replace(/\+/g, '%2B')
            .replace(/%20/g, '+');
    }

    function icsEscape(value) {
        return String(value == null ? '' : value)
            .replace(/\\/g, '\\\\')
            .replace(/;/g, '\\;')
            .replace(/,/g, '\\,')
            .replace(/\r?\n/g, '\\n');
    }

    function googleCalendarUrl(c) {
        return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
            '&text=' + calendarEncode(c.title) +
            '&dates=' + c.start + '%2F' + c.end +
            '&details=' + calendarEncode(c.description) +
            '&location=' + calendarEncode(c.location);
    }

    function buildICS(c) {
        var tz = c.timezone || 'Asia/Kolkata';
        return [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:' + (c.prodId || '-//VelouraInvite//Wedding//EN'),
            'BEGIN:VEVENT',
            'UID:' + c.uid,
            'DTSTART;TZID=' + tz + ':' + c.start,
            'DTEND;TZID=' + tz + ':' + c.end,
            'SUMMARY:' + icsEscape(c.title),
            'LOCATION:' + icsEscape(c.location),
            'DESCRIPTION:' + icsEscape(c.description),
            'END:VEVENT',
            'END:VCALENDAR'
        ].join('\r\n');
    }

    /* ------------------------------------------------------------------ */
    /* theme                                                               */
    /* ------------------------------------------------------------------ */

    function applyTheme(cfg) {
        var theme = cfg.theme || {};
        var root = document.documentElement;
        var rgb;

        if (theme.accent) root.style.setProperty('--accent', theme.accent);

        rgb = theme.accentRgb || hexToRgb(theme.accent);
        if (rgb) root.style.setProperty('--accent-rgb', rgb);

        if (theme.accentHover) root.style.setProperty('--accent-hover', theme.accentHover);

        rgb = theme.accentDeepRgb || hexToRgb(theme.accentDeep);
        if (rgb) root.style.setProperty('--accent-deep-rgb', rgb);

        rgb = theme.accentSoftRgb || hexToRgb(theme.accentSoft);
        if (rgb) root.style.setProperty('--accent-soft-rgb', rgb);

        var overlay = cfg.overlay || {};
        if (overlay.backgroundImage) {
            root.style.setProperty('--overlay-bg-image', 'url("' + overlay.backgroundImage + '")');
        }
    }

    /* ------------------------------------------------------------------ */
    /* generic bindings                                                    */
    /* ------------------------------------------------------------------ */

    function applyTextBindings(cfg) {
        var nodes = document.querySelectorAll('[data-cfg-text]');
        for (var i = 0; i < nodes.length; i++) {
            var value = get(cfg, nodes[i].getAttribute('data-cfg-text'));
            if (value === undefined || value === null) continue;
            nodes[i].textContent = value;
        }
    }

    function applyHtmlBindings(cfg) {
        var nodes = document.querySelectorAll('[data-cfg-html]');
        for (var i = 0; i < nodes.length; i++) {
            var value = get(cfg, nodes[i].getAttribute('data-cfg-html'));
            if (value === undefined || value === null) continue;
            nodes[i].innerHTML = value;
        }
    }

    /*
     * Footer lines that mix plain text with a link.
     *
     * They are rebuilt from text nodes instead of wrapper <span>s. Splitting
     * the sentence across elements makes the browser shape each run
     * separately, which shifts the following glyphs by a fraction of a pixel
     * compared with the original markup.
     */
    function applyFooterLines(cfg) {
        var footer = cfg.footer || {};
        var siteName = footer.siteName == null ? '' : String(footer.siteName);
        var siteUrl = footer.siteUrl == null ? '' : String(footer.siteUrl);
        var copy = String.fromCharCode(169);

        var copyright = document.querySelectorAll('[data-cfg-copyright]');
        for (var i = 0; i < copyright.length; i++) {
            var year = footer.copyrightYear == null ? '' : String(footer.copyrightYear);
            var rights = footer.rights == null ? '' : String(footer.rights);

            while (copyright[i].firstChild) copyright[i].removeChild(copyright[i].firstChild);

            copyright[i].appendChild(document.createTextNode(copy + ' ' + year + ' '));
            copyright[i].appendChild(buildSiteLink(siteUrl, siteName, 'color:inherit;text-decoration:none;'));
            copyright[i].appendChild(document.createTextNode('. ' + rights));
        }

        var powered = document.querySelectorAll('[data-cfg-powered]');
        for (var j = 0; j < powered.length; j++) {
            var label = footer.poweredBy == null ? '' : String(footer.poweredBy);

            while (powered[j].firstChild) powered[j].removeChild(powered[j].firstChild);

            powered[j].appendChild(document.createTextNode(label + ' '));
            powered[j].appendChild(buildSiteLink(siteUrl, siteName, null));
        }
    }

    function buildSiteLink(href, text, style) {
        var link = document.createElement('a');
        link.setAttribute('href', href);
        link.setAttribute('target', '_blank');
        if (style) link.setAttribute('style', style);
        link.appendChild(document.createTextNode(text));
        return link;
    }

    function applyAttrBindings(cfg) {
        var nodes = document.querySelectorAll('[data-cfg-attr]');
        for (var i = 0; i < nodes.length; i++) {
            var spec = nodes[i].getAttribute('data-cfg-attr') || '';
            var parts = spec.split(';');
            for (var j = 0; j < parts.length; j++) {
                var part = parts[j].trim();
                if (!part) continue;
                var colon = part.indexOf(':');
                if (colon < 0) continue;
                var attr = part.slice(0, colon).trim();
                var value = get(cfg, part.slice(colon + 1).trim());
                if (!attr || value === undefined || value === null) continue;
                var next = String(value);
                /* Skip unchanged values so an iframe is never reloaded needlessly. */
                if (nodes[i].getAttribute(attr) === next) continue;
                nodes[i].setAttribute(attr, next);
            }
        }
    }

    /*
     * Marquee blocks: <span>text <img src="..." alt=""></span>.
     * The existing spans are edited in place so the whitespace between them
     * (which the animation relies on) is never disturbed.
     */
    function applyMarqueeBindings(cfg) {
        var nodes = document.querySelectorAll('[data-cfg-marquee]');
        for (var i = 0; i < nodes.length; i++) {
            var items = get(cfg, nodes[i].getAttribute('data-cfg-marquee'));
            if (!Array.isArray(items)) continue;

            var spans = [];
            for (var c = 0; c < nodes[i].children.length; c++) {
                if (nodes[i].children[c].tagName === 'SPAN') spans.push(nodes[i].children[c]);
            }

            while (spans.length > items.length) {
                var last = spans.pop();
                last.parentNode.removeChild(last);
            }

            while (spans.length < items.length) {
                var clone = spans.length
                    ? spans[spans.length - 1].cloneNode(true)
                    : document.createElement('span');
                nodes[i].appendChild(clone);
                spans.push(clone);
            }

            for (var j = 0; j < spans.length; j++) {
                var item = items[j] || {};
                var text = item.text == null ? '' : String(item.text);
                var img = item.image ? ' <img src="' + escAttr(item.image) + '" alt="">' : '';
                spans[j].innerHTML = text + img;
            }
        }
    }

    /* Event cards: date, venue lines and phone numbers. */
    function applyEventBindings(cfg) {
        var nodes = document.querySelectorAll('[data-cfg-event]');
        for (var i = 0; i < nodes.length; i++) {
            var event = get(cfg, nodes[i].getAttribute('data-cfg-event'));
            if (!event) continue;
            var html = '<b>' + escText(event.dateText) + '</b> <br>\n';
            var lines = Array.isArray(event.venueLines) ? event.venueLines : [];
            for (var j = 0; j < lines.length; j++) {
                html += escText(lines[j]) + ' <br>\n';
            }
            var phones = Array.isArray(event.phones) ? event.phones : [];
            if (phones.length) {
                html += '<i class="fas fa-phone"></i> ';
                var parts = [];
                for (var k = 0; k < phones.length; k++) {
                    parts.push('<span style="color:#000;">' + escText(phones[k]) + '</span>');
                }
                html += parts.join(', ');
            }
            nodes[i].innerHTML = html;
        }
    }

    /* Gallery grid. Only rebuilt when the number of images changes. */
    function applyGallery(cfg) {
        var nodes = document.querySelectorAll('[data-cfg-gallery]');
        for (var i = 0; i < nodes.length; i++) {
            var gallery = get(cfg, nodes[i].getAttribute('data-cfg-gallery'));
            if (!gallery || !Array.isArray(gallery.images)) continue;

            var thumbs = nodes[i].querySelectorAll('a.thumb');
            if (thumbs.length === gallery.images.length) continue;

            var html = '';
            for (var j = 0; j < gallery.images.length; j++) {
                var src = gallery.images[j];
                html += '<div class="col-lg-3 col-md-3 col-sm-4 col-6">' +
                    '<a class="thumb not-active" href="' + escAttr(src) + '">' +
                    '<i class="fas fa-search"></i>' +
                    '<img src="' + escAttr(src) + '" alt="' + escAttr(gallery.alt || '') + '"/>' +
                    '</a></div>';
            }
            nodes[i].innerHTML = html;
        }
    }

    /* Hero carousel. Only rebuilt when the number of slides changes. */
    function applyHero(cfg) {
        var slides = cfg.hero && Array.isArray(cfg.hero.slides) ? cfg.hero.slides : null;
        if (!slides) return;

        var inner = document.querySelector('#carouselExampleControls .carousel-inner');
        if (!inner) return;

        var items = [];
        for (var c = 0; c < inner.children.length; c++) {
            if (inner.children[c].classList.contains('carousel-item')) items.push(inner.children[c]);
        }
        if (items.length === slides.length) return;

        var html = '';
        for (var i = 0; i < slides.length; i++) {
            var slide = slides[i] || {};
            var src = escAttr(slide.src || '');
            var alt = escAttr(slide.alt || '');
            html += '<div class="carousel-item' + (i === 0 ? ' active' : '') + '">' +
                '<div class="d-none d-sm-block"><img src="' + src + '" alt="' + alt + '"></div>' +
                '<div class="d-block d-sm-none"><img src="' + src + '" alt="' + alt + '"></div>' +
                '</div>';
        }
        inner.innerHTML = html;

        /* Rebuild the Bootstrap carousel so the new slide count is picked up. */
        var el = document.getElementById('carouselExampleControls');
        if (el && window.bootstrap && window.bootstrap.Carousel) {
            var instance = window.bootstrap.Carousel.getInstance(el);
            if (instance) instance.dispose();
            try { new window.bootstrap.Carousel(el); } catch (e) { /* leave it alone */ }
        }
    }

    /* ------------------------------------------------------------------ */
    /* calendar wiring                                                     */
    /* ------------------------------------------------------------------ */

    function applyCalendar(cfg) {
        var calendar = cfg.calendar;
        if (!calendar) return;

        var url = googleCalendarUrl(calendar);
        window.INVITATION_CALENDAR = {
            url: url,
            ics: buildICS(calendar),
            fileName: calendar.fileName || 'invitation.ics'
        };

        var links = document.querySelectorAll('#calendarMenu a[href^="https://calendar.google.com"]');
        for (var i = 0; i < links.length; i++) {
            if (links[i].getAttribute('href') === url) continue;
            links[i].setAttribute('href', url);
        }

        /*
         * The page declares its own global downloadICS(); this replaces it once
         * every body script has run, so the button uses the configured event.
         */
        window.downloadICS = function (e) {
            if (e && e.preventDefault) e.preventDefault();
            var blob = new Blob([window.INVITATION_CALENDAR.ics], { type: 'text/calendar;charset=utf-8' });
            var objectUrl = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = objectUrl;
            a.download = window.INVITATION_CALENDAR.fileName;
            a.click();
            URL.revokeObjectURL(objectUrl);
        };
    }

    /* ------------------------------------------------------------------ */
    /* apply + bootstrap                                                   */
    /* ------------------------------------------------------------------ */

    function applyConfig(cfg) {
        if (!cfg) return;
        CONFIG = cfg;
        window.INVITATION_CONFIG = cfg;

        applyTheme(cfg);
        applyTextBindings(cfg);
        applyHtmlBindings(cfg);
        applyFooterLines(cfg);
        applyAttrBindings(cfg);
        applyMarqueeBindings(cfg);
        applyEventBindings(cfg);
        applyGallery(cfg);
        applyHero(cfg);
        applyCalendar(cfg);

        document.dispatchEvent(new CustomEvent('invitation:config', {
            detail: cfg,
            bubbles: true
        }));
    }

    function loadConfig() {
        var injected = window.__INVITATION_CONFIG__;
        if (injected && typeof injected === 'object') {
            applyConfig(injected);
            readyResolve(injected);
            return;
        }

        if (typeof fetch !== 'function') {
            readyResolve(null);
            return;
        }

        fetch('config.json', { cache: 'no-store' })
            .then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            })
            .then(function (cfg) {
                applyConfig(cfg);
                readyResolve(cfg);
            })
            .catch(function () {
                /* No config available: the page keeps its built-in values. */
                readyResolve(null);
            });
    }

    /*
     * Parse-time bootstrap. When the server injected the config, the theme and
     * the countdown date are known before the body is parsed, so there is no
     * flash of the default values.
     */
    if (window.__INVITATION_CONFIG__ && typeof window.__INVITATION_CONFIG__ === 'object') {
        window.INVITATION_CONFIG = window.__INVITATION_CONFIG__;
        applyTheme(window.INVITATION_CONFIG);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', loadConfig);
    } else {
        loadConfig();
    }
}());
