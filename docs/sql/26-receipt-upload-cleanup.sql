-- After 25. Storage DELETE also needs SELECT visibility for unattached uploads.
-- Owners can inspect/clean their upload; parents still need attached receipt metadata.
BEGIN;
DROP POLICY IF EXISTS receipt_read ON storage.objects;
CREATE POLICY receipt_read ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'payment-receipts'
  AND (
    EXISTS (SELECT 1 FROM public.payment_receipts r WHERE r.path = storage.objects.name)
    OR EXISTS (
      SELECT 1 FROM public.child_instructor_relationships e
      WHERE e.id::text = (storage.foldername(name))[1] AND public.owns_billing(e.id)
    )
  )
);
NOTIFY pgrst, 'reload schema';
COMMIT;
