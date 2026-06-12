import { LightningElement, api, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import getFormConfig from '@salesforce/apex/DynamicFormBuilderController.getFormConfig';
import submitFormData from '@salesforce/apex/DynamicFormBuilderController.submitFormData';

const COLUMN_CLASS_MAP = {
    1: 'slds-col slds-size_1-of-1',
    2: 'slds-col slds-size_1-of-1 slds-medium-size_1-of-2',
    3: 'slds-col slds-size_1-of-1 slds-medium-size_1-of-3',
    4: 'slds-col slds-size_1-of-1 slds-medium-size_1-of-2 slds-large-size_1-of-4'
};

const GRID_CLASS_MAP = {
    1: 'slds-grid slds-wrap slds-gutters',
    2: 'slds-grid slds-wrap slds-gutters',
    3: 'slds-grid slds-wrap slds-gutters',
    4: 'slds-grid slds-wrap slds-gutters'
};

export default class DynamicFormBuilder extends LightningElement {

    // --- Public API Properties ---

    /** Developer name of the Form Config custom metadata record */
    @api formConfigName;

    /** Pass a JSON string directly instead of loading from metadata */
    @api formConfigJson;

    /** Target Salesforce object API name for data submission */
    @api targetObjectApiName;

    /** Pre-populate form with existing record data (JSON string or object) */
    @api
    get recordData() { return this._recordData; }
    set recordData(value) {
        this._recordData = typeof value === 'string' ? JSON.parse(value) : (value || {});
        if (this.isFormReady) this._applyRecordData();
    }

    @api submitLabel     = 'Submit';
    @api cancelLabel     = 'Cancel';
    @api successMessage  = 'Form submitted successfully!';
    @api showResetButton = false;
    @api showCancelButton = false;

    // --- Tracked State ---

    @track isLoading      = true;
    @track hasError       = false;
    @track errorMessage   = '';
    @track isFormReady    = false;
    @track isSubmitting   = false;
    @track isSubmitSuccess = false;
    @track hasFormErrors  = false;
    @track processedFields = [];

    _formConfig    = null;
    _formValues    = {};
    _fieldValidity = {};
    _recordData    = {};

    // --- Lifecycle ---

    connectedCallback() {
        this._loadFormConfig();
    }

    // --- Config Loading ---

    async _loadFormConfig() {
        this.isLoading   = true;
        this.hasError    = false;
        this.isFormReady = false;

        try {
            let config;

            if (this.formConfigJson) {
                config = typeof this.formConfigJson === 'string'
                    ? JSON.parse(this.formConfigJson)
                    : this.formConfigJson;
            } else if (this.formConfigName) {
                const raw = await getFormConfig({ configName: this.formConfigName });
                config = JSON.parse(raw);
            } else {
                throw new Error('Provide either formConfigJson or formConfigName.');
            }

            this._formConfig = config;
            this._processFields(config);
            this.isFormReady = true;

            if (Object.keys(this._recordData).length) {
                this._applyRecordData();
            }

        } catch (err) {
            this.hasError    = true;
            this.errorMessage = this._extractError(err);
        } finally {
            this.isLoading = false;
        }
    }

    _processFields(config) {
        const columns     = config.columns || 2;
        const columnClass = COLUMN_CLASS_MAP[columns] || COLUMN_CLASS_MAP[2];

        const sorted = [...(config.fields || [])].sort((a, b) => (a.order || 0) - (b.order || 0));

        this.processedFields = sorted.map(field => ({
            ...field,
            columnClass,
            value       : field.defaultValue !== undefined ? field.defaultValue : '',
            errorMessage: '',
            isValid     : true
        }));

        // Initialise value map
        this._formValues    = {};
        this._fieldValidity = {};
        this.processedFields.forEach(f => {
            this._formValues[f.fieldName]    = f.value;
            this._fieldValidity[f.fieldName] = !f.required; // required fields start invalid until touched
        });
    }

    _applyRecordData() {
        this.processedFields = this.processedFields.map(field => ({
            ...field,
            value: this._recordData[field.fieldName] !== undefined
                ? this._recordData[field.fieldName]
                : field.value
        }));
        Object.keys(this._recordData).forEach(key => {
            this._formValues[key] = this._recordData[key];
        });
    }

    // --- Event Handlers ---

    handleFieldChange(event) {
        const { fieldName, value } = event.detail;
        this._formValues[fieldName] = value;

        // Update processedFields so child re-renders with new value if needed
        this.processedFields = this.processedFields.map(f =>
            f.fieldName === fieldName ? { ...f, value } : f
        );

        this.dispatchEvent(new CustomEvent('fieldchange', {
            detail: { fieldName, value, allValues: { ...this._formValues } },
            bubbles: true,
            composed: true
        }));
    }

    handleFieldValidation(event) {
        const { fieldName, isValid } = event.detail;
        this._fieldValidity[fieldName] = isValid;
        this.hasFormErrors = Object.values(this._fieldValidity).some(v => !v);
    }

    async handleSubmit(event) {
        event.preventDefault();

        if (!this._validateAll()) return;

        this.isSubmitting = true;
        try {
            if (this.targetObjectApiName) {
                await submitFormData({
                    objectApiName : this.targetObjectApiName,
                    fieldDataJson : JSON.stringify(this._formValues)
                });
            }

            this.isSubmitSuccess = true;
            this.isFormReady     = false;

            this.dispatchEvent(new CustomEvent('formsubmit', {
                detail: { formData: { ...this._formValues }, success: true },
                bubbles: true,
                composed: true
            }));

            this._showToast('Success', this.successMessage, 'success');

        } catch (err) {
            const msg = this._extractError(err);
            this._showToast('Error', msg, 'error');
            this.dispatchEvent(new CustomEvent('formsubmit', {
                detail: { formData: { ...this._formValues }, success: false, error: msg },
                bubbles: true,
                composed: true
            }));
        } finally {
            this.isSubmitting = false;
        }
    }

    handleReset() {
        this._processFields(this._formConfig);
        this.hasFormErrors   = false;
        this.isSubmitSuccess = false;
        this.dispatchEvent(new CustomEvent('formreset', { bubbles: true, composed: true }));
    }

    handleCancel() {
        this.dispatchEvent(new CustomEvent('formcancel', { bubbles: true, composed: true }));
    }

    // --- Public API Methods ---

    /** Programmatically trigger form submission */
    @api
    submit() {
        this.handleSubmit(new Event('submit'));
    }

    /** Reset the form to initial state */
    @api
    reset() {
        this.handleReset();
    }

    /** Get current form values */
    @api
    getFormValues() {
        return { ...this._formValues };
    }

    /** Set a specific field value programmatically */
    @api
    setFieldValue(fieldName, value) {
        this._formValues[fieldName] = value;
        this.processedFields = this.processedFields.map(f =>
            f.fieldName === fieldName ? { ...f, value } : f
        );
    }

    // --- Validation ---

    _validateAll() {
        // Ask each child field component to report validity
        const fields = this.template.querySelectorAll('c-dynamic-form-field');
        let allValid = true;
        fields.forEach(field => {
            if (!field.reportValidity()) allValid = false;
        });
        this.hasFormErrors = !allValid;
        return allValid;
    }

    // --- Computed Getters ---

    get formTitle() {
        return this._formConfig?.title || 'Dynamic Form';
    }

    get formDescription() {
        return this._formConfig?.description || '';
    }

    get gridClass() {
        const columns = this._formConfig?.columns || 2;
        return GRID_CLASS_MAP[columns] || GRID_CLASS_MAP[2];
    }

    // --- Helpers ---

    _showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    _extractError(err) {
        if (err?.body?.message) return err.body.message;
        if (err?.message)       return err.message;
        return 'An unexpected error occurred.';
    }
}
