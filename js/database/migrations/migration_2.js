// js/database/migrations/migration_2.js
module.exports = {
  up: async function(db) {
    return new Promise((resolve, reject) => {
      db.exec(`
        -- Customer visits table (tracks individual visits for analytics)
        CREATE TABLE IF NOT EXISTS customer_visits (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          venue_id INTEGER NOT NULL,
          visit_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          customer_type TEXT NOT NULL,
          group_size INTEGER NOT NULL DEFAULT 1,
          total_spent REAL NOT NULL DEFAULT 0,
          satisfaction INTEGER NOT NULL DEFAULT 50,
          status TEXT NOT NULL DEFAULT 'active',
          metadata TEXT DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (venue_id) REFERENCES venues(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_customer_visits_venue
          ON customer_visits(venue_id);

        CREATE INDEX IF NOT EXISTS idx_customer_visits_date
          ON customer_visits(visit_date);

        CREATE INDEX IF NOT EXISTS idx_customer_visits_status
          ON customer_visits(status);
      `, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  },

  down: async function(db) {
    return new Promise((resolve, reject) => {
      db.exec(`
        DROP TABLE IF EXISTS customer_visits;
      `, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
};
