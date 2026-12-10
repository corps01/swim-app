-- Extend instructor-owned payment document settings for receipt identity and assets.
-- Existing JSON settings remain valid and the client supplies backward-compatible defaults.
BEGIN;

CREATE OR REPLACE FUNCTION public.save_payment_document_settings(config jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public SET row_security=off AS $$
DECLARE k text; prev jsonb;
BEGIN
 IF NOT public.auth_user_is_instructor() THEN RAISE EXCEPTION 'Instructor account required'; END IF;
 IF jsonb_typeof(config)<>'object' THEN RAISE EXCEPTION 'Document settings must be structured fields'; END IF;
 FOR k IN SELECT jsonb_object_keys(config) LOOP
  IF k NOT IN ('displayName','invoiceTitle','receiptTitle','amountLabel','dueLabel','studentLabel','contact','footer','showLogo','showStudent','showCourse','showDue','showReference','showBasePrice','legalName','addressLine1','addressLine2','city','region','postalCode','country','phone','email','website','taxId','taxIdLabel','signerName','signerTitle','logoPath','signaturePath','accentColor','currency','locale','dateFormat','pageSize','showSignature','showTaxId','showFooter','receiptPrefix','nextReceiptNumber')
    OR length(config->>k)>1000 THEN RAISE EXCEPTION 'Invalid document field'; END IF;
  IF k='nextReceiptNumber' THEN
   IF jsonb_typeof(config->k)<>'number' OR (config->>k)::numeric<1 OR (config->>k)::numeric<>trunc((config->>k)::numeric) THEN RAISE EXCEPTION 'Receipt number must be a positive whole number'; END IF;
  ELSIF k LIKE 'show%' THEN
   IF jsonb_typeof(config->k)<>'boolean' THEN RAISE EXCEPTION 'Visibility fields must be true or false'; END IF;
  ELSIF jsonb_typeof(config->k)<>'string' THEN RAISE EXCEPTION 'Document text fields must be text';
  END IF;
 END LOOP;
 IF coalesce(config->>'accentColor','#0f766e') !~ '^#[0-9A-Fa-f]{6}$' THEN RAISE EXCEPTION 'Accent color must be a six-digit hex color'; END IF;
 IF coalesce(config->>'pageSize','letter') NOT IN ('letter','a4') THEN RAISE EXCEPTION 'Page size must be Letter or A4'; END IF;
 IF coalesce(config->>'currency','USD') !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'Currency must be a three-letter code'; END IF;
 SELECT settings INTO prev FROM public.payment_document_settings WHERE instructor_id=auth.uid() FOR UPDATE;
 INSERT INTO public.payment_document_settings VALUES(auth.uid(),config,now()) ON CONFLICT(instructor_id) DO UPDATE SET settings=excluded.settings,updated_at=now();
 INSERT INTO public.billing_history(instructor_id,actor_id,action,before_value,after_value) VALUES(auth.uid(),auth.uid(),'document_settings_saved',prev,config);
END $$;
REVOKE ALL ON FUNCTION public.save_payment_document_settings(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_payment_document_settings(jsonb) TO authenticated;

UPDATE storage.buckets SET file_size_limit=2097152
WHERE id='instructor-branding';

COMMIT;
