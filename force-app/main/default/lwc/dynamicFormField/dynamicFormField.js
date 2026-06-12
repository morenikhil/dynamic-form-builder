import { LightningElement, api, track } from 'lwc';

const FIELD_TYPES = {
    TEXT          : 'text',
    EMAIL         : 'email',
    PHONE         : 'phone',
    NUMBER        : 'number',
    CURRENCY      : 'currency',
    PERCENT       : 'percent',
    DATE          : 'date',
    DATETIME      : 'datetime',
    CHECKBOX      : 'checkbox',
    TOGGLE        : 'toggle',
    TEXTAREA      : 'textarea',
    PICKLIST      : 'picklist',
    MULTIPICKLIST : 'multipicklist',
    URL           : 'url',
    PASSWORD      : 'password',
    RADIO         : 'radio',
    CHECKBOX_GROUP: 'checkboxgroup',
    LOOKUP        : 'lookup',
    DISPLAY_TEXT  : 'displaytext',
    SEPARATOR     : 'separator'
};

export default class DynamicFormField extends LightningElement {

    @api fieldConfig = {};

    // --- Type guards ---

    get isText()          { return this._type() === FIELD_TYPES.TEXT; }
    get isEmail()         { return this._type() === FIELD_TYPES.EMAIL; }
    get isPhone()         { return this._type() === FIELD_TYPES.PHONE; }
    get isNumber()        { return this._type() === FIELD_TYPES.NUMBER; }
    get isCurrency()      { return this._type() === FIELD_TYPES.CURRENCY; }
    get isPercent()       { return this._type() === FIELD_TYPES.PERCENT; }
    get isDate()          { return this._type() === FIELD_TYPES.DATE; }
    get isDatetime()      { return this._type() === FIELD_TYPES.DATETIME; }
    get isCheckbox()      { return this._type() === FIELD_TYPES.CHECKBOX; }
    get isToggle()        { return this._type() === FIELD_TYPES.TOGGLE; }
    get isTextarea()      { return this._type() === FIELD_TYPES.TEXTAREA; }
    get isPicklist()      { return this._type() === FIELD_TYPES.PICKLIST; }
    get isMultiPicklist() { return this._type() === FIELD_TYPES.MULTIPICKLIST; }
    get isUrl()           { return this._type() === FIELD_TYPES.URL; }
    get isPassword()      { return this._type() === FIELD_TYPES.PASSWORD; }
    get isRadio()         { return this._type() === FIELD_TYPES.RADIO; }
    get isCheckboxGroup() { return this._type() === FIELD_TYPES.CHECKBOX_GROUP; }
    get isLookup()        { return this._type() === FIELD_TYPES.LOOKUP; }
    get isDisplayText()   { return this._type() === FIELD_TYPES.DISPLAY_TEXT; }
    get isSeparator()     { return this._type() === FIELD_TYPES.SEPARATOR; }

    get fieldWrapperClass() {
        const base = 'field-wrapper';
        return this.fieldConfig.customClass
            ? `${base} ${this.fieldConfig.customClass}`
            : base;
    }

    get requiredMessage() {
        return this.fieldConfig.requiredMessage || `${this.fieldConfig.label} is required.`;
    }

    get picklistPlaceholder() {
        return this.fieldConfig.placeholder || '-- Select an option --';
    }

    // --- Event Handlers ---

    handleChange(event) {
        const value = event.detail.value;
        this._emitChange(value);
        this._emitValidate(event.target.checkValidity ? event.target.checkValidity() : true);
    }

    handleCheckboxChange(event) {
        const value = event.detail.checked;
        this._emitChange(value);
        this._emitValidate(true);
    }

    handleLookupChange(event) {
        const value = event.detail.recordId;
        this._emitChange(value);
        this._emitValidate(!!value || !this.fieldConfig.required);
    }

    handleBlur() {
        // Trigger validation feedback on blur for better UX
        const input = this._getInputElement();
        if (input?.reportValidity) {
            const isValid = input.checkValidity();
            this._emitValidate(isValid);
        }
    }

    // --- Public API ---

    /** Called by parent to trigger validation UI */
    @api
    reportValidity() {
        const input = this._getInputElement();
        if (input?.reportValidity) {
            const isValid = input.reportValidity();
            this._emitValidate(isValid);
            return isValid;
        }
        // Non-input fields (display text, separator) are always valid
        return true;
    }

    @api
    checkValidity() {
        const input = this._getInputElement();
        return input?.checkValidity ? input.checkValidity() : true;
    }

    // --- Private Helpers ---

    _type() {
        return (this.fieldConfig.type || FIELD_TYPES.TEXT).toLowerCase();
    }

    _getInputElement() {
        return (
            this.template.querySelector('lightning-input')       ||
            this.template.querySelector('lightning-textarea')    ||
            this.template.querySelector('lightning-combobox')    ||
            this.template.querySelector('lightning-dual-listbox')||
            this.template.querySelector('lightning-radio-group') ||
            this.template.querySelector('lightning-checkbox-group')
        );
    }

    _emitChange(value) {
        this.dispatchEvent(new CustomEvent('valuechange', {
            detail  : { fieldName: this.fieldConfig.fieldName, value },
            bubbles : true,
            composed: true
        }));
    }

    _emitValidate(isValid) {
        this.dispatchEvent(new CustomEvent('validate', {
            detail  : { fieldName: this.fieldConfig.fieldName, isValid },
            bubbles : true,
            composed: true
        }));
    }
}
