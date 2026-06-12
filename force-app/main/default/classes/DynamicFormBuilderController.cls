/**
 * Apex controller for the dynamicFormBuilder LWC.
 * Handles form config retrieval from Custom Metadata and dynamic record creation.
 */
public with sharing class DynamicFormBuilderController {

    /**
     * Returns the JSON configuration for a given FormConfig__mdt developer name.
     * The JSON is stored in the Config_JSON__c long text field on the metadata record.
     */
    @AuraEnabled(cacheable=true)
    public static String getFormConfig(String configName) {
        if (String.isBlank(configName)) {
            throw new AuraHandledException('configName is required.');
        }

        List<FormConfig__mdt> configs = [
            SELECT  Config_JSON__c,
                    Title__c,
                    Description__c,
                    Columns__c,
                    Target_Object__c
            FROM    FormConfig__mdt
            WHERE   DeveloperName = :configName
            LIMIT   1
        ];

        if (configs.isEmpty()) {
            throw new AuraHandledException('No form configuration found for: ' + configName);
        }

        FormConfig__mdt config = configs[0];

        // If a raw JSON blob is stored, return it directly
        if (String.isNotBlank(config.Config_JSON__c)) {
            return config.Config_JSON__c;
        }

        // Otherwise, build JSON from related FormFieldConfig__mdt records
        List<FormFieldConfig__mdt> fieldRecords = [
            SELECT  Field_Name__c,
                    Label__c,
                    Field_Type__c,
                    Is_Required__c,
                    Default_Value__c,
                    Placeholder__c,
                    Help_Text__c,
                    Max_Length__c,
                    Min_Length__c,
                    Field_Order__c,
                    Is_Disabled__c,
                    Is_Read_Only__c,
                    Options_JSON__c,
                    Validation_Pattern__c,
                    Pattern_Message__c,
                    Lookup_Object__c
            FROM    FormFieldConfig__mdt
                    WHERE   Form_Config__r.DeveloperName = :configName
            ORDER BY Field_Order__c ASC NULLS LAST
        ];

        return buildConfigJson(config, fieldRecords);
    }

    /**
     * Dynamically creates a Salesforce record from form submission data.
     * fieldDataJson: JSON string of { fieldApiName: value } pairs.
     */
    @AuraEnabled
    public static String submitFormData(String objectApiName, String fieldDataJson) {
        if (String.isBlank(objectApiName)) {
            throw new AuraHandledException('objectApiName is required.');
        }
        if (String.isBlank(fieldDataJson)) {
            throw new AuraHandledException('fieldDataJson is required.');
        }

        Map<String, Object> fieldData = (Map<String, Object>) JSON.deserializeUntyped(fieldDataJson);

        SObject newRecord = Schema.getGlobalDescribe()
                                  .get(objectApiName)
                                  ?.newSObject();

        if (newRecord == null) {
            throw new AuraHandledException('Unknown object: ' + objectApiName);
        }

        Map<String, Schema.SObjectField> fieldMap = Schema.getGlobalDescribe()
                                                          .get(objectApiName)
                                                          .getDescribe()
                                                          .fields
                                                          .getMap();

        for (String fieldName : fieldData.keySet()) {
            if (!fieldMap.containsKey(fieldName)) continue;

            Schema.DescribeFieldResult dfr = fieldMap.get(fieldName).getDescribe();
            if (!dfr.isCreateable()) continue;

            Object rawValue = fieldData.get(fieldName);
            newRecord.put(fieldName, castFieldValue(dfr.getType(), rawValue));
        }

        insert newRecord;
        return newRecord.Id;
    }

    // ── Private helpers ──────────────────────────────────────────────────────

    private static String buildConfigJson(FormConfig__mdt config, List<FormFieldConfig__mdt> fields) {
        Map<String, Object> root = new Map<String, Object>();
        root.put('title',       config.Title__c);
        root.put('description', config.Description__c);
        root.put('columns',     config.Columns__c != null ? Integer.valueOf(config.Columns__c) : 2);

        List<Map<String, Object>> fieldList = new List<Map<String, Object>>();
        for (FormFieldConfig__mdt f : fields) {
            Map<String, Object> field = new Map<String, Object>();
            field.put('fieldName',        f.Field_Name__c);
            field.put('label',            f.Label__c);
            field.put('type',             f.Field_Type__c);
            field.put('required',         f.Is_Required__c);
            field.put('disabled',         f.Is_Disabled__c);
            field.put('readOnly',         f.Is_Read_Only__c);
            field.put('defaultValue',     f.Default_Value__c);
            field.put('placeholder',      f.Placeholder__c);
            field.put('helpText',         f.Help_Text__c);
            field.put('maxLength',        f.Max_Length__c);
            field.put('minLength',        f.Min_Length__c);
            field.put('order',            f.Field_Order__c);
            field.put('pattern',          f.Validation_Pattern__c);
            field.put('patternMessage',   f.Pattern_Message__c);
            field.put('lookupObject',     f.Lookup_Object__c);

            if (String.isNotBlank(f.Options_JSON__c)) {
                field.put('options', JSON.deserializeUntyped(f.Options_JSON__c));
            }

            fieldList.add(field);
        }
        root.put('fields', fieldList);
        return JSON.serialize(root);
    }

    private static Object castFieldValue(Schema.DisplayType fieldType, Object rawValue) {
        if (rawValue == null) return null;
        String strVal = String.valueOf(rawValue);

        switch on fieldType {
            when BOOLEAN                       { return Boolean.valueOf(strVal); }
            when INTEGER                       { return Integer.valueOf(strVal); }
            when DOUBLE, CURRENCY, PERCENT     { return Double.valueOf(strVal); }
            when DATE                          { return Date.valueOf(strVal); }
            when DATETIME                      { return DateTime.valueOf(strVal); }
            when else                          { return strVal; }
        }
    }
}
