// js/database/dao/eventDAO.js
const { DatabaseManager } = require('../databaseManager');
const { createLogger } = require('../../utils/logger');

class EventDAO {
  constructor() {
    this.db = DatabaseManager.getInstance();
    this.logger = createLogger();
  }

  async createEvent(event) {
    try {
      const eventRecord = {
        type: event.type,
        subtype: event.subtype,
        description: event.description,
        venue_id: event.venueId,
        staff_id: event.staffId,
        city: event.city,
        scheduled_year: event.scheduledYear,
        scheduled_month: event.scheduledMonth,
        scheduled_day: event.scheduledDay,
        scheduled_hour: event.scheduledHour,
        recurring: event.recurring ? 1 : 0,
        triggered: 0,
        created_at: new Date().toISOString()
      };
      return await this.db.insert('events', eventRecord);
    } catch (error) {
      this.logger.error(`Error creating event: ${error.message}`, 'DATABASE');
      throw error;
    }
  }

  async getEventById(id) {
    try {
      const record = await this.db.getById('events', id);
      return record ? this.mapRecordToEvent(record) : null;
    } catch (error) {
      this.logger.error(`Error retrieving event ${id}: ${error.message}`, 'DATABASE');
      throw error;
    }
  }

  async getUpcomingEvents() {
    try {
      const records = await this.db.query(
        'SELECT * FROM events WHERE triggered = 0 ORDER BY scheduled_year, scheduled_month, scheduled_day, scheduled_hour'
      );
      return records.map(record => this.mapRecordToEvent(record));
    } catch (error) {
      this.logger.error(`Error retrieving upcoming events: ${error.message}`, 'DATABASE');
      throw error;
    }
  }

  async updateEvent(id, eventData) {
    try {
      const updateData = {};
      if (eventData.triggered !== undefined) {
        updateData.triggered = eventData.triggered ? 1 : 0;
        updateData.triggered_at = new Date().toISOString();
      }
      return await this.db.update('events', id, updateData);
    } catch (error) {
      this.logger.error(`Error updating event ${id}: ${error.message}`, 'DATABASE');
      throw error;
    }
  }

  async deleteEvent(id) {
    try {
      return await this.db.delete('events', id);
    } catch (error) {
      this.logger.error(`Error deleting event ${id}: ${error.message}`, 'DATABASE');
      throw error;
    }
  }

  mapRecordToEvent(record) {
    return {
      id: record.id,
      type: record.type,
      subtype: record.subtype,
      description: record.description,
      venueId: record.venue_id,
      staffId: record.staff_id,
      city: record.city,
      scheduledYear: record.scheduled_year,
      scheduledMonth: record.scheduled_month,
      scheduledDay: record.scheduled_day,
      scheduledHour: record.scheduled_hour,
      recurring: record.recurring === 1,
      triggered: record.triggered === 1,
      triggeredAt: record.triggered_at,
      createdAt: record.created_at
    };
  }
}

module.exports = EventDAO;
