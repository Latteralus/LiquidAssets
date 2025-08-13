// js/database/dao/reportDAO.js
const { DatabaseManager } = require('../databaseManager');
const { createLogger } = require('../../utils/logger');

class ReportDAO {
  constructor() {
    this.db = DatabaseManager.getInstance();
    this.logger = createLogger();
  }

  async createReport(reportData) {
    try {
      return await this.db.insert('reports', reportData);
    } catch (error) {
      this.logger.error(`Error creating report: ${error.message}`, 'DATABASE');
      throw error;
    }
  }

  async getReports(venueId, reportType) {
    try {
      const query = `
        SELECT * FROM reports
        WHERE venue_id = ? AND type = ?
        ORDER BY date DESC
      `;
      const records = await this.db.query(query, [venueId, reportType]);
      return records.map(record => {
        let content = {};
        try {
          if (typeof record.content === 'string') {
            content = JSON.parse(record.content);
          } else if (typeof record.content === 'object') {
            content = record.content;
          }
        } catch (e) {
          this.logger.error(`Error parsing report content: ${e.message}`);
        }
        return {
          ...content,
          id: record.id,
          date: record.date,
          type: record.type
        };
      });
    } catch (error) {
      this.logger.error(`Error getting reports for venue ${venueId}: ${error.message}`, 'DATABASE');
      throw error;
    }
  }
}

module.exports = ReportDAO;
