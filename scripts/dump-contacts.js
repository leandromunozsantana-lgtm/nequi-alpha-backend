const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('C:/Users/anciz/Downloads/backend/data.sqlite');
console.log(JSON.stringify(db.prepare('SELECT user_id,kind,nombre,value,contact_key FROM contacts').all(), null, 1));
