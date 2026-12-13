export const versionTwo = `
  CREATE TRIGGER detach_deleted_topic BEFORE DELETE ON topics
  BEGIN
    UPDATE tasks SET topic_id = NULL WHERE topic_id = OLD.id AND subject_id = OLD.subject_id;
  END;
`;
