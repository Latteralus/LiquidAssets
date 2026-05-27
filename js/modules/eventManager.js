// js/modules/eventManager.js
const { isDatabaseAvailable, withDatabaseFallback } = require('../database/dbUtils');
const { createLogger } = require('../utils/logger');
const eventBus = require('../utils/eventBus');
const time = require('./time');

class EventManager {
  constructor(game) {
    this.game = game;
    this.logger = createLogger(game);
    this.events = [];
    this.eventHistory = [];
    this.eventProbability = 0.1;
    this.useDatabase = isDatabaseAvailable(game, 'db');

    // Load persisted events on startup
    if (isDatabaseAvailable(this.game)) {
      this.loadEventsFromDatabase();
    }

    this.logger.info('Event Management System initialized', 'SYSTEM');
  }

  /**
   * Loads pending events from the database into memory
   */
  async loadEventsFromDatabase() {
    try {
      const rows = await this.game.dbAPI.db.query(
        `SELECT * FROM events WHERE triggered = 0 ORDER BY created_at ASC`
      );
      if (rows && rows.length > 0) {
        this.events = rows.map(r => this.mapRowToEvent(r));
        this.logger.info(`Loaded ${this.events.length} pending events from database`, 'DATABASE');
      }
    } catch (error) {
      this.logger.error(`Error loading events from database: ${error.message}`, 'DATABASE');
    }
  }

  /**
   * Schedules an event and persists it to the database
   * @param {Object} event - Event object
   */
  async scheduleEvent(event) {
    this.events.push(event);

    if (isDatabaseAvailable(this.game)) {
      try {
        const id = await this.game.dbAPI.db.insert('events', {
          type: event.type,
          subtype: event.subtype || null,
          description: event.description,
          venue_id: event.venueId || null,
          staff_id: event.staffId || null,
          city: event.city || null,
          scheduled_year: event.scheduledYear || null,
          scheduled_month: event.scheduledMonth || null,
          scheduled_day: event.scheduledDay || null,
          scheduled_hour: event.scheduledHour || null,
          recurring: event.recurring ? 1 : 0,
          triggered: 0
        });
        event._dbId = id;
      } catch (error) {
        this.logger.error(`Error persisting event: ${error.message}`, 'DATABASE');
      }
    }
  }

  /**
   * Cancels a scheduled event
   * @param {string|number} eventId - Event ID
   * @returns {boolean} True if cancelled
   */
  cancelEvent(eventId) {
    const index = this.events.findIndex(e => e.id === eventId);
    if (index !== -1) {
      const event = this.events[index];
      this.events.splice(index, 1);

      if (isDatabaseAvailable(this.game) && event._dbId) {
        this.game.dbAPI.db.query(
          `DELETE FROM events WHERE id = ?`,
          [event._dbId]
        ).catch(err => this.logger.error(`Error deleting event: ${err.message}`, 'DATABASE'));
      }
      return true;
    }
    return false;
  }

  /**
   * Main check called each game tick — runs scheduled and random events
   */
  checkForRandomEvents() {
    this.checkScheduledEvents();

    if (Math.random() > this.eventProbability) return;

    const categories = ['customer', 'staff', 'venue', 'city', 'financial'];
    const category = categories[Math.floor(Math.random() * categories.length)];

    switch (category) {
      case 'customer':   this.triggerCustomerEvent(); break;
      case 'staff':      this.triggerStaffEvent(); break;
      case 'venue':      this.triggerVenueEvent(); break;
      case 'city':       this.triggerCityEvent(); break;
      case 'financial':  this.triggerFinancialEvent(); break;
    }
  }

  /**
   * Checks all scheduled events and fires any that are due
   */
  checkScheduledEvents() {
    if (this.events.length === 0) return;

    const currentTime = this.game.timeManager
      ? this.game.timeManager.getGameTime()
      : (time ? time.getGameTime() : null);

    if (!currentTime) return;

    for (let i = this.events.length - 1; i >= 0; i--) {
      const event = this.events[i];

      if (this.isEventDue(event, currentTime)) {
        this.triggerEvent(event);

        if (!event.recurring) {
          this.events.splice(i, 1);
          this.markEventTriggered(event, currentTime);
        }

        this.eventHistory.push({ ...event, triggeredAt: { ...currentTime } });
        eventBus.emit('eventTriggered', event);
      }
    }
  }

  /**
   * Marks an event as triggered in the database
   * @private
   */
  async markEventTriggered(event, currentTime) {
    if (!isDatabaseAvailable(this.game) || !event._dbId) return;
    try {
      await this.game.dbAPI.db.query(
        `UPDATE events SET triggered = 1, triggered_at = ? WHERE id = ?`,
        [new Date().toISOString(), event._dbId]
      );
    } catch (error) {
      this.logger.error(`Error marking event triggered: ${error.message}`, 'DATABASE');
    }
  }

  isEventDue(event, currentTime) {
    if (event.scheduledYear !== undefined && currentTime.year < event.scheduledYear) return false;
    if (event.scheduledMonth !== undefined && currentTime.month < event.scheduledMonth) return false;
    if (event.scheduledDay !== undefined && currentTime.day < event.scheduledDay) return false;
    if (event.scheduledHour !== undefined && currentTime.hour < event.scheduledHour) return false;
    return true;
  }

  triggerEvent(event) {
    this.logger.info(`Event: ${event.description}`, 'EVENT');

    switch (event.type) {
      case 'health_inspection':  this.handleHealthInspection(event); break;
      case 'equipment_failure':  this.handleEquipmentFailure(event); break;
      case 'staff_event':        this.handleStaffEvent(event); break;
      case 'customer_event':     this.handleCustomerEvent(event); break;
      case 'financial_event':    this.handleFinancialEvent(event); break;
      case 'city_event':         this.handleCityEvent(event); break;
      case 'venue_event':        this.handleVenueEvent(event); break;
    }
  }

  handleHealthInspection(event) {
    const venue = this.game.venueManager.getVenue(event.venueId);
    if (!venue) return;

    this.logger.warning('Health inspector has arrived for a surprise inspection!', 'EVENT');

    const cleanlinessScore = venue.stats.cleanliness;
    let equipmentScore = 0;
    let equipmentCount = 0;

    if (venue.inventory && venue.inventory.equipment) {
      venue.inventory.equipment.forEach(eq => {
        equipmentScore += eq.condition;
        equipmentCount++;
      });
      equipmentScore = equipmentCount > 0 ? equipmentScore / equipmentCount : 0;
    }

    const overallScore = (cleanlinessScore * 0.6) + (equipmentScore * 0.4);

    if (overallScore >= 80) {
      this.logger.success('Health inspection passed with flying colors! This will boost your reputation.', 'EVENT');
      venue.stats.popularity += 5;
    } else if (overallScore >= 60) {
      this.logger.success('Health inspection passed, but with some minor issues noted.', 'EVENT');
      venue.stats.popularity += 2;
    } else if (overallScore >= 40) {
      this.logger.error('Health inspection failed. You must address cleanliness issues immediately.', 'EVENT');
      venue.stats.popularity -= 5;

      const fine = 200 + Math.round((60 - overallScore) * 10);
      this.game.state.player.cash -= fine;
      this.logger.error(`You've been fined €${fine} for health code violations.`, 'EVENT');
      this.recordFineTransaction(fine, venue, 'health_inspection');
    } else {
      this.logger.error('Health inspection failed critically! Your venue has been temporarily closed!', 'EVENT');
      venue.stats.popularity -= 15;

      const fine = 500 + Math.round((40 - overallScore) * 20);
      this.game.state.player.cash -= fine;
      this.logger.error(`You've been fined €${fine} for serious health code violations.`, 'EVENT');
      this.recordFineTransaction(fine, venue, 'health_inspection');
    }

    if (this.game.cityManager) {
      this.game.cityManager.scheduleHealthInspection(venue.city, venue.id);
    }
  }

  handleEquipmentFailure(event) {
    const venue = this.game.venueManager.getVenue(event.venueId);
    if (!venue || !venue.inventory || !venue.inventory.equipment) return;

    const equipment = venue.inventory.equipment.find(eq => eq.name === event.equipmentName);
    if (!equipment) return;

    this.logger.error(`Your ${event.equipmentName} has broken down and needs repairs!`, 'EVENT');
    equipment.condition = 0;

    if (event.equipmentName === 'Kitchen Equipment') {
      this.logger.error("You can't serve food until it's repaired!", 'EVENT');
    } else if (event.equipmentName === 'Sound System') {
      this.logger.error("The atmosphere in your venue has suffered due to the broken sound system.", 'EVENT');
      venue.stats.atmosphere = Math.max(0, venue.stats.atmosphere - 20);
    } else if (event.equipmentName === 'Lighting Rig') {
      this.logger.error("The venue's lighting has failed, affecting the atmosphere.", 'EVENT');
      venue.stats.atmosphere = Math.max(0, venue.stats.atmosphere - 15);
    }
  }

  handleStaffEvent(event) {
    const staff = this.game.staffManager?.getStaff(event.staffId);
    if (!staff) return;

    switch (event.subtype) {
      case 'sick_day':
        this.logger.warning(`${staff.name} has called in sick today.`, 'EVENT');
        staff.isWorking = false;
        break;
      case 'quit':
        this.logger.error(`${staff.name} has quit unexpectedly!`, 'EVENT');
        this.game.staffManager.fireStaff(staff.id);
        break;
      case 'raise_request':
        const raiseAmount = Math.round(staff.wage * 0.1);
        this.logger.warning(`${staff.name} is requesting a raise of €${raiseAmount}/week.`, 'EVENT');
        break;
    }
  }

  handleCustomerEvent(event) {
    const venue = this.game.venueManager.getVenue(event.venueId);
    if (!venue) return;

    switch (event.subtype) {
      case 'vip_visit':
        this.logger.success("A VIP customer has visited your venue! Their positive review has boosted your popularity.", 'EVENT');
        venue.stats.popularity = Math.min(100, venue.stats.popularity + 5);
        break;
      case 'complaint':
        this.logger.error("A customer has filed a complaint about your venue.", 'EVENT');
        venue.stats.popularity = Math.max(0, venue.stats.popularity - 3);
        break;
      case 'food_poisoning':
        this.logger.error("A customer has reported food poisoning from your venue!", 'EVENT');
        venue.stats.popularity = Math.max(0, venue.stats.popularity - 10);
        break;
      case 'group_booking':
        this.logger.success("A large group has made a booking at your venue!", 'EVENT');
        break;
    }
  }

  handleFinancialEvent(event) {
    const venue = this.game.venueManager.getVenue(event.venueId);
    if (!venue) return;

    switch (event.subtype) {
      case 'tax_audit':
        this.logger.warning("Your business is being audited by tax authorities.", 'EVENT');
        break;
      case 'price_increase':
        this.logger.warning(`The price of ${event.itemType} has increased due to market changes.`, 'EVENT');
        if (venue.inventory && venue.inventory[event.itemType]) {
          venue.inventory[event.itemType].forEach(item => {
            item.costPrice = Math.round(item.costPrice * 1.2 * 100) / 100;
          });
        }
        break;
      case 'rent_increase':
        const increase = Math.round(venue.finances.rentPerMonth * 0.1);
        this.logger.warning(`Your landlord has increased the rent by €${increase}/month.`, 'EVENT');
        venue.finances.rentPerMonth += increase;
        break;
    }
  }

  handleCityEvent(event) {
    const city = this.game.cityManager?.getCity(event.city);
    if (!city) return;

    switch (event.subtype) {
      case 'festival':
        this.logger.success(`A festival is happening in ${event.city}! More customers are visiting the area.`, 'EVENT');
        this.game.cityManager.updateCityPopularity(event.city, 10);
        break;
      case 'construction':
        this.logger.warning(`Major construction work has started near your venue in ${event.city}, affecting customer access.`, 'EVENT');
        this.game.cityManager.updateCityPopularity(event.city, -5);
        break;
      case 'regulation_change':
        this.logger.warning(`New regulations have been introduced in ${event.city} affecting ${event.regulationType}.`, 'EVENT');
        this.game.cityManager.updateRegulation(event.city, event.regulationType, -1);
        break;
    }
  }

  handleVenueEvent(event) {
    const venue = this.game.venueManager?.getVenue(event.venueId);
    if (!venue) return;

    switch (event.subtype) {
      case 'maintenance_issue':
        this.logger.warning('A maintenance issue has been reported at your venue.', 'EVENT');
        venue.stats.cleanliness = Math.max(0, (venue.stats.cleanliness || 100) - 10);
        break;
      case 'noise_complaint':
        this.logger.warning('Your neighbors have filed a noise complaint about your venue.', 'EVENT');
        venue.stats.popularity = Math.max(0, venue.stats.popularity - 2);
        break;
    }
  }

  // --- Random event triggers ---

  triggerCustomerEvent() {
    const venue = this.game.state.currentVenue;
    if (!venue) return;

    const events = [
      { type: 'customer_event', subtype: 'vip_visit',     description: 'VIP customer visit',   venueId: venue.id },
      { type: 'customer_event', subtype: 'complaint',      description: 'Customer complaint',    venueId: venue.id },
      { type: 'customer_event', subtype: 'group_booking',  description: 'Large group booking',   venueId: venue.id }
    ];

    if (venue.type === 'Restaurant' || venue.type === 'Fast Food') {
      events.push({ type: 'customer_event', subtype: 'food_poisoning', description: 'Food poisoning incident', venueId: venue.id });
    }

    this.triggerEvent(events[Math.floor(Math.random() * events.length)]);
  }

  triggerStaffEvent() {
    const venue = this.game.state.currentVenue;
    if (!venue || !venue.staff || venue.staff.length === 0) return;

    const randomStaffId = venue.staff[Math.floor(Math.random() * venue.staff.length)];
    const staff = this.game.staffManager?.getStaff(randomStaffId);
    if (!staff) return;

    const events = [
      { type: 'staff_event', subtype: 'sick_day',     description: `${staff.name} called in sick`,    staffId: staff.id, venueId: venue.id },
      { type: 'staff_event', subtype: 'raise_request', description: `${staff.name} requested a raise`, staffId: staff.id, venueId: venue.id }
    ];

    if (staff.morale < 30) {
      events.push({ type: 'staff_event', subtype: 'quit', description: `${staff.name} quit unexpectedly`, staffId: staff.id, venueId: venue.id });
    }

    this.triggerEvent(events[Math.floor(Math.random() * events.length)]);
  }

  triggerVenueEvent() {
    const venue = this.game.state.currentVenue;
    if (!venue) return;

    const events = [];

    if (venue.inventory && venue.inventory.equipment) {
      venue.inventory.equipment.forEach(equipment => {
        if (equipment.condition < 30 || Math.random() < 0.2) {
          events.push({
            type: 'equipment_failure',
            description: `${equipment.name} broke down`,
            equipmentName: equipment.name,
            venueId: venue.id
          });
        }
      });
    }

    events.push({ type: 'venue_event', subtype: 'maintenance_issue', description: 'Maintenance issue at venue', venueId: venue.id });

    if (venue.type === 'Nightclub') {
      events.push({ type: 'venue_event', subtype: 'noise_complaint', description: 'Noise complaint from neighbors', venueId: venue.id });
    }

    if (events.length === 0) return;
    this.triggerEvent(events[Math.floor(Math.random() * events.length)]);
  }

  triggerCityEvent() {
    const venue = this.game.state.currentVenue;
    if (!venue) return;

    const city = venue.city;
    const events = [
      { type: 'city_event', subtype: 'festival',          description: `Festival in ${city}`,         city },
      { type: 'city_event', subtype: 'construction',       description: `Construction near venue in ${city}`, city },
      {
        type: 'city_event',
        subtype: 'regulation_change',
        description: `New regulations in ${city}`,
        regulationType: Math.random() < 0.5 ? 'noise' : 'hours',
        city
      }
    ];

    this.triggerEvent(events[Math.floor(Math.random() * events.length)]);
  }

  triggerFinancialEvent() {
    const venue = this.game.state.currentVenue;
    if (!venue) return;

    const events = [
      { type: 'financial_event', subtype: 'tax_audit',      description: 'Tax audit',                venueId: venue.id },
      { type: 'financial_event', subtype: 'price_increase',  description: 'Supplier price increase',  itemType: Math.random() < 0.5 ? 'drinks' : 'food', venueId: venue.id },
      { type: 'financial_event', subtype: 'rent_increase',   description: 'Rent increase',            venueId: venue.id }
    ];

    this.triggerEvent(events[Math.floor(Math.random() * events.length)]);
  }

  // --- Helpers ---

  /**
   * Records a fine as a financial transaction
   * @private
   */
  recordFineTransaction(fine, venue, subcategory) {
    if (!this.game.financialManager) return;

    const gameTime = this.game.timeManager
      ? this.game.timeManager.getGameTime()
      : (time ? time.getGameTime() : {});

    this.game.financialManager.recordTransaction({
      type: 'expense',
      category: 'fines',
      subcategory,
      amount: fine,
      date: { ...gameTime },
      venueId: venue.id
    });
  }

  /**
   * Maps a database row to an event object
   * @private
   */
  mapRowToEvent(row) {
    return {
      _dbId: row.id,
      type: row.type,
      subtype: row.subtype,
      description: row.description,
      venueId: row.venue_id,
      staffId: row.staff_id,
      city: row.city,
      scheduledYear: row.scheduled_year,
      scheduledMonth: row.scheduled_month,
      scheduledDay: row.scheduled_day,
      scheduledHour: row.scheduled_hour,
      recurring: !!row.recurring
    };
  }
}

module.exports = EventManager;
