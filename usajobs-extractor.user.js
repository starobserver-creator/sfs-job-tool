// ==UserScript==
// @name         USAJOBS Job Details Extractor
// @namespace    local.sfs-job-tool
// @version      1.2.0
// @description  Extract job details and up to 250 words of duties locally.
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
    const text = node => clean(node?.textContent);
    const field = (root, label) => {
        const term = [...root.querySelectorAll('dt')].find(node => text(node).toLowerCase() === label.toLowerCase());
        return term?.nextElementSibling?.matches('dd') ? text(term.nextElementSibling) : '';
    };

    function extract() {
        const duties = [...document.querySelectorAll('#joa-duties li, #joa-duties p')].map(text);
        const description = clean([...new Set(duties)].filter(Boolean).join(' '));
        const contacts = [...document.querySelectorAll('[id="agencycontact"]')];
        const contactName = contacts.map(node => text(node.querySelector('.text-xl, h4'))).find(Boolean) || '';
        const contactText = contacts.map(text).join(' ');
        const email = contactText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
        // shortcut: split only unambiguous two-part personal names; review compound names manually.
        const personalName = /^[\p{L}][\p{L}'’.-]*\s+[\p{L}][\p{L}'’.-]*$/u.test(contactName)
            && !/\b(help|desk|team|office|support|recruitment|recruiting|staffing|human|resources|contact|center|centre|service|services|agency|personnel|division|branch)\b/i.test(contactName);
        const nameParts = personalName ? contactName.split(' ') : [];
        const locations = [...new Set([...document.querySelectorAll('[data-location-text]')].map(node => text(node.querySelector('.font-bold')) || clean(node.getAttribute('data-location-text'))))]
            .filter(Boolean).map(location => {
                const match = location.match(/^(.*?),\s*([A-Za-z]{2})$/);
                return match ? { city: match[1], state: match[2].toUpperCase(), location }
                    : { city: '', state: /^(?:[A-Za-z]{2}|Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|District of Columbia)$/i.test(location) ? location : '', location };
            });

        return {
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
            dutyLocations: locations,
        };
    }

    function fillSfs(data) {
        const keys = ['jobTitle', 'jobDescription', 'announcementNumber', 'agencyEmail', 'contactFirstName', 'contactLastName', 'agencyType', 'department', 'agency'];
        if (!data || keys.some(key => typeof data[key] !== 'string') || !Array.isArray(data.dutyLocations)
            || data.dutyLocations.some(item => !item || ['city', 'state', 'location'].some(key => typeof item[key] !== 'string'))) {
            throw new Error('Saved job data is invalid. Save the job again on USAJOBS.');
        }
        const warnings = [];
        const agencySelect = document.getElementById('ddlAgencyType');
        let agencyType = data.agencyType;
        // Only classify this known executive department; generic Federal government is ambiguous.
        if (agencyType === 'Federal government' && data.department === 'Department of the Army') agencyType = 'Federal Executive';
        const option = [...agencySelect.options].find(item => text(item).toLowerCase() === agencyType.toLowerCase());
        if (!option) warnings.push('Agency type needs manual selection.');
        const values = {
            txtJob: data.jobTitle,
            txtUSAJobsControlNumber: data.announcementNumber,
            ddlAgencyType: option?.value || '0',
            txtAgencyName: data.agency,
            txtDutyLocation: data.dutyLocations.map(item => [item.city, item.state].filter(Boolean).join(', ') || item.location).join('; '),
            txtContactFirstName: data.contactFirstName,
            txtContactLastName: data.contactLastName,
            txtContactEmail: data.agencyEmail,
            txtDescription: clean(data.jobDescription).split(/\s+/).slice(0, 250).join(' '),
        };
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
        return `Filled ${updates.length} fields. Nothing submitted. Date Applied and Status unchanged. ${warnings.join(' ')}`;
    }

    const isSfs = !!document.querySelector('#txtJob') && !!document.querySelector('#ddlAgencyType');
    if ((!isSfs && !document.querySelector('.usajobs-joa-banner__title')) || document.getElementById('sfs-job-extractor')) return;
    const button = document.createElement('button');
    button.id = 'sfs-job-extractor';
    button.type = 'button';
    button.textContent = isSfs ? 'Fill saved job details' : 'Save job details';
    button.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483646;padding:12px 18px;background:#163b60;color:white;border:2px solid white;border-radius:6px;cursor:pointer;';
    document.body.append(button);

    const storageKey = 'sfs-saved-job';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.style.cssText = 'position:fixed;bottom:70px;right:20px;max-width:420px;z-index:2147483646;padding:12px;background:white;color:#18202a;border:1px solid #687789;';
    status.hidden = true;
    document.body.append(status);
    button.title = isSfs ? 'Overwrite matching fields using the last saved job. Nothing is submitted.' : 'Save this job in browser storage, replacing the previous saved job.';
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
                await GM_setValue(storageKey, data);
                status.textContent = `Saved: ${data.jobTitle} (${data.announcementNumber}). Open SFS and click Fill saved job details. This replaces the previously saved job.`;
            }
        } catch (error) {
            status.textContent = `Unable to ${isSfs ? 'fill' : 'save'}: ${error.message}`;
        } finally {
            button.disabled = false;
        }
    });
})();
