@IsTest
private class DynamicFormBuilderControllerTest {

    // ── getFormConfig ────────────────────────────────────────────────────────

    @IsTest
    static void getFormConfig_blankName_throwsException() {
        Boolean threw = false;
        try {
            DynamicFormBuilderController.getFormConfig('');
        } catch (AuraHandledException e) {
            threw = true;
        }
        System.assert(threw, 'Expected AuraHandledException for blank configName');
    }

    @IsTest
    static void getFormConfig_notFound_throwsException() {
        Boolean threw = false;
        try {
            DynamicFormBuilderController.getFormConfig('NonExistent_Config_XYZ');
        } catch (AuraHandledException e) {
            threw = true;
        }
        System.assert(threw, 'Expected AuraHandledException for missing config');
    }

    // ── submitFormData ───────────────────────────────────────────────────────

    @IsTest
    static void submitFormData_blankObject_throwsException() {
        Boolean threw = false;
        try {
            DynamicFormBuilderController.submitFormData('', '{"LastName":"Test"}');
        } catch (AuraHandledException e) {
            threw = true;
        }
        System.assert(threw, 'Expected AuraHandledException for blank objectApiName');
    }

    @IsTest
    static void submitFormData_blankJson_throwsException() {
        Boolean threw = false;
        try {
            DynamicFormBuilderController.submitFormData('Contact', '');
        } catch (AuraHandledException e) {
            threw = true;
        }
        System.assert(threw, 'Expected AuraHandledException for blank fieldDataJson');
    }

    @IsTest
    static void submitFormData_invalidObject_throwsException() {
        Boolean threw = false;
        try {
            DynamicFormBuilderController.submitFormData('FakeObject__xyz', '{"Name":"Test"}');
        } catch (AuraHandledException e) {
            threw = true;
        }
        System.assert(threw, 'Expected AuraHandledException for invalid object');
    }

    @IsTest
    static void submitFormData_validContact_createsRecord() {
        String fieldJson = JSON.serialize(new Map<String, Object>{
            'LastName'  => 'TestContact',
            'FirstName' => 'Dynamic',
            'Email'     => 'dynamic@test.com'
        });

        Test.startTest();
        String recordId = DynamicFormBuilderController.submitFormData('Contact', fieldJson);
        Test.stopTest();

        System.assertNotEquals(null, recordId, 'Record Id should be returned');
        Contact created = [SELECT LastName, FirstName, Email FROM Contact WHERE Id = :recordId];
        System.assertEquals('TestContact', created.LastName);
        System.assertEquals('Dynamic',     created.FirstName);
        System.assertEquals('dynamic@test.com', created.Email);
    }

    @IsTest
    static void submitFormData_unknownField_skipsGracefully() {
        String fieldJson = JSON.serialize(new Map<String, Object>{
            'LastName'           => 'SkipTest',
            'NonExistentField__xyz' => 'ignored'
        });

        Test.startTest();
        String recordId = DynamicFormBuilderController.submitFormData('Contact', fieldJson);
        Test.stopTest();

        System.assertNotEquals(null, recordId, 'Record should still be created');
    }
}
