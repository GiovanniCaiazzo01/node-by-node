-- Lab: add marker 2 with note 'My lab row survives'.
-- Make rerunning the file safe: the existing row must not be overwritten.
-- TODO: write the INSERT statement here.
SELECT id, note FROM lab_marker WHERE id = 2;
