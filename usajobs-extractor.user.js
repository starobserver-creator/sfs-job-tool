// ==UserScript==
// @name         USAJOBS Job Details Extractor
// @namespace    local.sfs-job-tool
// @version      1.5.0
// @description  Extract job details and summarize duties locally with Chrome built-in AI.
// @match        https://usajobs.gov/*
// @match        https://www.usajobs.gov/*
// @match        https://sfs.opm.gov/*
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-idle
// ==/UserScript==

(() => {
    'use strict';

    const clean = value => (value || '').replace(/\s+/g, ' ').trim();
    // Drop pay-plan grade artifacts such as "NH03." / "NH04:" or "GS-12." that are not part of duty text.
    const gradeCode = /^[A-Z]{2,4}[-\s]?\d{1,3}[A-Z]?[.:]?$/;
    const stripGrade = value => {
        const stripped = value
            .replace(/^[A-Z]{2,4}[-\s]?\d{1,3}[A-Z]?[.:]\s*/, '')
            .replace(/^[A-Z]{2,4}[-\s]?\d{1,3}[A-Z]?\s+(?=[A-Z])/, '');
        return gradeCode.test(stripped) ? '' : stripped;
    };
    // Position summaries and qualification lines are not duties.
    const summary = /^(?:(?:This|The) (?:position|incumbent) (?:serves|is)|(?:Experienced|Experience) in)\b/i;
    const dutyText = value => {
        const cleaned = stripGrade(clean(value));
        return summary.test(cleaned) ? '' : cleaned;
    };
    // SFS Description of Activity validator rejects < > & and needs text: write one paragraph without them or colons.
    const paragraph = value => clean(clean(value)
        .split(/(?<=[.!?])\s+/)
        .map(dutyText)
        .filter(Boolean)
        .join(' '))
        .replace(/[*_`#]/g, '')
        .replace(/(?<=\d)\s*:\s*(?=\d)/g, '')
        .replace(/\s*:\s*/g, '. ')
        .replace(/(^|[.!?]\s+)[-–—•▪◦]\s*/g, '$1')
        .replace(/\s*&\s*/g, ' and ')
        .replace(/\s*<\s*/g, ' less than ')
        .replace(/\s*>\s*/g, ' greater than ')
        .replace(/\.(?:\s*\.)+/g, '.')
        .replace(/(^|[.!?])\s+([a-z])/g, (_, lead, letter) => `${lead} ${letter.toUpperCase()}`)
        .replace(/^[a-z]/, letter => letter.toUpperCase())
        .replace(/[<>&]/g, '')
        .trim();

    // Chrome built-in AI (Gemini Nano) rewrites the duties as a complete summary when the on-device model is ready.
    const isChrome = () => /\bChrome\//.test(navigator.userAgent) && !/\b(?:Edg|EdgiOS|EdgA|OPR|SamsungBrowser|YaBrowser|Vivaldi)\//.test(navigator.userAgent);
    const modelApi = () => {
        if (!isChrome()) return null;
        const scopes = [globalThis];
        if (typeof unsafeWindow !== 'undefined' && unsafeWindow) scopes.push(unsafeWindow);
        for (const scope of scopes) {
            if (typeof scope.LanguageModel?.create === 'function') return scope.LanguageModel;
            if (typeof scope.ai?.languageModel?.create === 'function') return scope.ai.languageModel;
        }
        return null;
    };
    const summaryInstruction = 'You write a short description of federal job duties for a Scholarship for Service activity record. Write one complete plain-text paragraph that sounds like a hiring manager wrote it: direct, clear, plain English, present tense duty sentences such as "Leads the team" or "Reviews security controls". Keep the job posting\'s terminology and keywords exactly, such as RMF, Zero Trust, continuous monitoring, authorization, and system names; do not replace them with generic words. Write "and" instead of the ampersand symbol, for example "POA and M". Do not use past tense, such as "executed on", "was responsible for", or "experienced in". Condense the duties into the most important two to four sentences. Be as concise as possible: about 35 to 50 words and no more than 320 characters. Do not copy grade levels, lists, or position summary lines such as "This position serves as". Do not use colons, bullet points, markdown, or the characters < > &. Do not add facts that are not in the duties.';
    async function summarizeJob(rawDescription) {
        const fallback = paragraph(rawDescription).split(/\s+/).slice(0, 250).join(' ');
        if (!fallback) return { text: '', ai: false };
        const api = modelApi();
        if (!api) return { text: fallback, ai: false };
        let session;
        try {
            if (typeof api.availability === 'function' && (await api.availability()) !== 'available') return { text: fallback, ai: false };
            const initialPrompts = [{ role: 'system', content: summaryInstruction }];
            try {
                session = await api.create({ initialPrompts, expectedInputLanguages: ['en'], expectedOutputLanguages: ['en'] });
            } catch {
                try { session = await api.create({ initialPrompts }); } catch { session = await api.create(); }
            }
            if (typeof session?.prompt !== 'function') return { text: fallback, ai: false };
            const answer = await session.prompt(`Rewrite these job duties as one concise paragraph in present tense, as a hiring manager would describe the job:\n\n${fallback}`);
            const text = paragraph(answer).split(/\s+/).slice(0, 250).join(' ');
            return text ? { text, ai: true } : { text: fallback, ai: false };
        } catch {
            return { text: fallback, ai: false };
        } finally {
            try { session?.destroy?.(); } catch {}
        }
    }
    const text = node => clean(node?.textContent);
    const field = (root, label) => {
        const term = [...root.querySelectorAll('dt')].find(node => text(node).toLowerCase() === label.toLowerCase());
        return term?.nextElementSibling?.matches('dd') ? text(term.nextElementSibling) : '';
    };

    function extract(document = window.document) {
        const duties = [...document.querySelectorAll('#joa-duties li, #joa-duties p')].map(text).map(dutyText).filter(Boolean);
        const description = paragraph([...new Set(duties)].join(' '));
        const contacts = [...document.querySelectorAll('[id="agencycontact"]')];
        const contactName = contacts.map(node => text(node.querySelector('.text-xl, h4'))).find(Boolean) || '';
        const contactText = contacts.map(text).join(' ');
        const email = contactText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
        // shortcut: split only unambiguous two-part personal names; review compound names manually.
        const personalName = /^[\p{L}][\p{L}'’.-]*\s+[\p{L}][\p{L}'’.-]*$/u.test(contactName)
            && !/\b(help|desk|team|office|support|recruitment|recruiting|staffing|human|resources|contact|center|centre|service|services|agency|personnel|division|branch)\b/i.test(contactName);
        const nameParts = personalName ? contactName.split(' ') : [];
        // Save only the first recognized duty location. Some pages join locations with semicolons.
        const locations = [...new Set([...document.querySelectorAll('[data-location-text]')]
            .flatMap(node => (text(node.querySelector('.font-bold')) || clean(node.getAttribute('data-location-text'))).split(';'))
            .map(clean).filter(Boolean))].map(location => {
                const match = location.match(/^(.*?),\s*([A-Za-z]{2})$/);
                return match ? { city: match[1], state: match[2].toUpperCase(), location }
                    : { city: '', state: /^(?:[A-Za-z]{2}|Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|District of Columbia)$/i.test(location) ? location : '', location };
            });
        const firstLocation = locations.find(item => item.state) || locations[0];

        return {
            announcementStatus: [...document.querySelectorAll('.badge')].map(text).find(value => /^(Accepting applications|Reviewing applications|Hiring complete|Job canceled|Closed)$/i.test(value)) || '',
            jobTitle: text(document.querySelector('.usajobs-joa-banner__title')),
            jobDescription: description.split(/\s+/).slice(0, 250).join(' '),
            announcementNumber: field(document, 'Announcement number'),
            agencyEmail: email,
            contactFirstName: nameParts[0] || '',
            contactLastName: nameParts[1] || '',
            contactName,
            contactWebsite: contacts.flatMap(node => [...node.querySelectorAll('a[href^="https:"]')]).map(node => node.href)[0] || '',
            agencyType: document.querySelector('.usajobs-joa-banner__agency') ? 'Federal government' : '',
            department: text(document.querySelector('.usajobs-joa-banner__dept')),
            agency: text(document.querySelector('.usajobs-joa-banner__agency')),
            dutyLocations: firstLocation ? [firstLocation] : [],
        };
    }

    function appliedDate(value) {
        if (typeof value !== 'string') return '';
        const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (!match) return '';
        const [, month, day, year] = match.map(Number);
        const date = new Date(year, month - 1, day);
        if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return '';
        return `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}/${year}`;
    }

    const storageKey = 'sfs-saved-job';
    // Dashboard controls stay outside the site's accordion and application actions.
    if (/^\/applicant\/dashboard\/applications\/?$/i.test(location.pathname)) {
        let saving = false;
        // Prepared jobs start as soon as the page loads, or on hover/focus, so the click does not wait for the fetch and summary.
        const prepared = new Map();
        const requested = new Set();
        const prefetchQueue = [];
        let prefetching = 0;
        async function prepareJob(id, card, url) {
            const rawDate = text(card).match(/You applied on (\d{1,2}\/\d{1,2}\/\d{4})\b/i)?.[1] || '';
            const dateApplied = appliedDate(rawDate);
            const response = await fetch(url.href, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000) });
            if (!response.ok) throw new Error(`Announcement unavailable (${response.status}).`);
            const jobDocument = new DOMParser().parseFromString(await response.text(), 'text/html');
            if (!jobDocument.querySelector('.usajobs-joa-banner__title')) throw new Error('No supported announcement found. Open the announcement to check it.');
            const data = extract(jobDocument);
            if (!data.announcementStatus) data.announcementStatus = text(card.querySelector('.badge'));
            const controlNumber = field(jobDocument, 'Control number');
            if (controlNumber !== id) throw new Error('Announcement identity could not be verified. No data saved.');
            const description = await summarizeJob(data.jobDescription);
            data.jobDescription = description.text;
            return { record: { ...data, dateApplied, controlNumber }, ai: description.ai };
        }
        function startPrepare(id, card, url) {
            if (!prepared.has(id)) {
                const promise = prepareJob(id, card, url);
                promise.catch(() => prepared.delete(id));
                prepared.set(id, promise);
            }
            return prepared.get(id);
        }
        function pumpPrefetch() {
            while (prefetching < 2 && prefetchQueue.length) {
                prefetching++;
                prefetchQueue.shift()().catch(() => {}).finally(() => { prefetching--; pumpPrefetch(); });
            }
        }
        function queuePrepare(id, card, url) {
            if (requested.has(id) || prepared.has(id)) return;
            requested.add(id);
            prefetchQueue.push(() => startPrepare(id, card, url));
            pumpPrefetch();
        }
        function addDashboardButtons() {
            for (const card of document.querySelectorAll('#applicationContent article')) {
                if (card.querySelector('[data-sfs-save]')) continue;
                const link = [...card.querySelectorAll('a[href]')].find(node => text(node) === 'Full job announcement');
                if (!link) continue;
                const url = new URL(link.href, location.href);
                if (url.origin !== location.origin || !/^\/job\/\d+\/?$/i.test(url.pathname)) continue;
                const button = document.createElement('button');
                button.type = 'button';
                button.dataset.sfsSave = url.pathname.match(/\d+/)[0];
                button.textContent = 'Save job for SFS';
                button.style.cssText = 'margin:8px;padding:8px 12px;background:#163b60;color:white;border-radius:6px;cursor:pointer;';
                const status = document.createElement('p');
                status.setAttribute('role', 'status');
                status.dataset.sfsStatus = '';
                card.append(button, status);
                queuePrepare(button.dataset.sfsSave, card, url);
                const prepare = () => { if (!saving) startPrepare(button.dataset.sfsSave, card, url).catch(() => {}); };
                button.addEventListener('pointerenter', prepare);
                button.addEventListener('focus', prepare);
                button.addEventListener('click', async () => {
                    if (saving) {
                        status.textContent = 'Another job is being saved. Wait, then try again.';
                        return;
                    }
                    saving = true;
                    button.disabled = true;
                    // Only one job is saved at a time, so clear earlier "Saved" messages.
                    for (const other of document.querySelectorAll('[data-sfs-status]')) if (other !== status) other.textContent = '';
                    status.textContent = 'Reading announcement…';
                    try {
                        const id = button.dataset.sfsSave;
                        const ready = prepared.get(id) || startPrepare(id, card, url);
                        prepared.delete(id);
                        const { record, ai } = await ready;
                        await GM_setValue(storageKey, record);
                        status.textContent = `Saved: ${record.jobTitle}. ${ai ? 'Description summarized with Chrome built-in AI.' : 'Chrome built-in AI summary unavailable; description uses the duties text.'} ${record.dateApplied ? `Applied: ${record.dateApplied}.` : 'Applied date unavailable; SFS Date Applied will be cleared.'} Open SFS and click Fill saved job details. This replaces the previous saved job.`;
                    } catch (error) {
                        status.textContent = `Unable to save: ${error.message} Previous saved job unchanged.`;
                    } finally {
                        saving = false;
                        button.disabled = false;
                    }
                });
            }
        }
        addDashboardButtons();
        new MutationObserver(addDashboardButtons).observe(document.body, { childList: true, subtree: true });
        return;
    }

    function fillSfs(data) {
        const keys = ['jobTitle', 'jobDescription', 'announcementNumber', 'agencyEmail', 'contactFirstName', 'contactLastName', 'agencyType', 'department', 'agency'];
        if (!data || keys.some(key => typeof data[key] !== 'string') || !Array.isArray(data.dutyLocations)
            || data.dutyLocations.some(item => !item || ['city', 'state', 'location'].some(key => typeof item[key] !== 'string'))) {
            throw new Error('Saved job data is invalid. Save the job again on USAJOBS.');
        }
        const warnings = [];
        const useAgencyContact = !clean(data.contactFirstName) && !clean(data.contactLastName) && !!clean(data.agency);
        if (useAgencyContact) warnings.push('Agency name used in Contact First Name; no personal name was extracted. Review this field.');
        const agencySelect = document.getElementById('ddlAgencyType');
        let agencyType = data.agencyType;
        // Only classify this known executive department; generic Federal government is ambiguous.
        if (agencyType === 'Federal government' && data.department === 'Department of the Army') agencyType = 'Federal Executive';
        const option = [...agencySelect.options].find(item => text(item).toLowerCase() === agencyType.toLowerCase());
        if (!option) warnings.push('Agency type needs manual selection.');
        const firstLocation = data.dutyLocations.find(item => clean(item.state));
        const description = paragraph(data.jobDescription).split(/\s+/).slice(0, 250).join(' ');
        const values = {
            txtJob: data.jobTitle,
            txtUSAJobsControlNumber: data.announcementNumber,
            ddlAgencyType: option?.value || '0',
            txtAgencyName: data.agency,
            txtDutyLocation: firstLocation ? [clean(firstLocation.city), clean(firstLocation.state)].filter(Boolean).join(', ') : '',
            txtContactFirstName: useAgencyContact ? clean(data.agency) : data.contactFirstName,
            txtContactLastName: data.contactLastName,
            txtContactEmail: data.agencyEmail,
            txtDescription: description,
        };
        // The SFS Description field is required; an empty value would fail validation.
        if (!description) {
            delete values.txtDescription;
            warnings.push('Description unavailable. Description of Activity unchanged; enter it manually.');
        }
        if (data.dutyLocations.some(item => !clean(item.state))) {
            warnings.push('Non-geographic or unrecognized locations omitted. Check Duty Location manually.');
        }
        if (Object.hasOwn(data, 'dateApplied')) {
            if (typeof data.dateApplied !== 'string' || (data.dateApplied && !appliedDate(data.dateApplied))) {
                throw new Error('Saved applied date is invalid. Save the job again from the dashboard.');
            }
            values.txtDate = appliedDate(data.dateApplied);
            if (!values.txtDate) warnings.push('Applied date unavailable. Date Applied cleared; enter it manually.');
        } else {
            warnings.push('No saved applied date. Date Applied unchanged; check it manually.');
        }
        if (typeof data.announcementStatus === 'string' && /^accepting applications$/i.test(clean(data.announcementStatus))) {
            const appliedOption = [...(document.getElementById('ddlStatus')?.options || [])].find(item => text(item).toLowerCase() === 'applied');
            if (!appliedOption) throw new Error('Applied status option unavailable. No fields changed.');
            values.ddlStatus = appliedOption.value;
            warnings.push('Status set to Applied: announcement was accepting applications when saved.');
        } else {
            warnings.push('Status unchanged: announcement is closed or its open status is unknown.');
        }
        const updates = Object.entries(values).map(([id, value]) => {
            const element = document.getElementById(id);
            if (!element || element.disabled || element.readOnly) throw new Error(`Field unavailable: ${id}. No fields changed.`);
            if (element.maxLength >= 0 && value.length > element.maxLength) {
                warnings.push(`${element.title || id} shortened to fit ${element.maxLength} characters.`);
                const clipped = value.slice(0, element.maxLength);
                value = id === 'txtDescription' && /\s/.test(clipped) ? clipped.replace(/\s+\S*$/, '').trimEnd() : clipped;
            }
            return [element, value];
        });
        for (const [element, value] of updates) {
            element.value = value;
            element.dispatchEvent(new Event('input', { bubbles: true }));
            element.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return `Filled ${updates.length} fields. Nothing submitted. ${warnings.join(' ')}`;
    }

    const isSfs = !!document.querySelector('#txtJob') && !!document.querySelector('#ddlAgencyType');
    if ((!isSfs && !document.querySelector('.usajobs-joa-banner__title')) || document.getElementById('sfs-job-extractor')) return;
    const button = document.createElement('button');
    button.id = 'sfs-job-extractor';
    button.type = 'button';
    button.textContent = isSfs ? 'Fill saved job details' : 'Save job details';
    button.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483646;padding:12px 18px;background:#163b60;color:white;border:2px solid white;border-radius:6px;cursor:pointer;';
    document.body.append(button);

    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.style.cssText = 'position:fixed;bottom:70px;right:20px;max-width:420px;z-index:2147483646;padding:12px;background:white;color:#18202a;border:1px solid #687789;';
    status.hidden = true;
    document.body.append(status);
    button.title = isSfs ? 'Overwrite matching fields using the last saved job. Nothing is submitted.' : 'Save this job in browser storage, replacing the previous saved job.';
    // Start the summary before the click on an announcement page so the save feels fast.
    let prewarm = null;
    if (!isSfs) {
        const data = extract();
        const promise = summarizeJob(data.jobDescription);
        promise.catch(() => {});
        prewarm = { source: data.jobDescription, promise };
    }
    button.addEventListener('click', async () => {
        button.disabled = true;
        status.hidden = false;
        try {
            if (isSfs) {
                const data = await GM_getValue(storageKey, null);
                if (!data) throw new Error('No saved job. Click Save job details on a USAJOBS announcement first.');
                status.textContent = `${fillSfs(data)} Job: ${data.jobTitle} (${data.announcementNumber}).`;
            } else {
                const data = extract();
                const ready = prewarm && prewarm.source === data.jobDescription ? prewarm.promise : null;
                prewarm = null;
                const description = await (ready || summarizeJob(data.jobDescription));
                data.jobDescription = description.text;
                await GM_setValue(storageKey, data);
                status.textContent = `Saved: ${data.jobTitle} (${data.announcementNumber}). ${description.ai ? 'Description summarized with Chrome built-in AI.' : 'Chrome built-in AI summary unavailable; description uses the duties text.'} Open SFS and click Fill saved job details. This replaces the previously saved job.`;
            }
        } catch (error) {
            status.textContent = `Unable to ${isSfs ? 'fill' : 'save'}: ${error.message}`;
        } finally {
            button.disabled = false;
        }
    });
})();
