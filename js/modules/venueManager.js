// Venue Manager - Handles venue creation, updates, and management

const VenueCreator = require('./venue/venueCreator');
const LayoutGenerator = require('./venue/layoutGenerator');
const VenueUpgrader = require('./venue/venueUpgrader');
const { VENUE_SIZES } = require('../config');
const { createLogger } = require('../utils/logger');
const { withDatabaseFallback } = require('../database/dbUtils');

class VenueManager {
  constructor(game) {
    this.game = game;
    this.logger = createLogger(game);
    this.venueCreator = new VenueCreator(game);
    this.layoutGenerator = new LayoutGenerator();
    this.venueUpgrader = new VenueUpgrader(game);
    
    // Whether we're using database storage
    this.useDatabase = false;
    
    // Check database availability
    this.checkDatabaseAvailability();
    this.setupEventListeners();
  }

  setupEventListeners() {
    const eventBus = require('../utils/eventBus');
    eventBus.on('healthInspectionFinished', async (data) => {
      const venue = await this.getVenue(data.venueId);
      if (venue) {
        venue.stats.popularity += data.popularityChange;
        venue.stats.lastHealthInspection = new Date().toISOString();
        venue.stats.healthInspectionScore = data.score;
        await this.updateVenueStats(venue);
      }
    });
  }
  
  async checkDatabaseAvailability() {
    // Check if database API is available and initialized
    try {
      const status = await this.game.dbAPI.getStatus();
      this.useDatabase = status && status.initialized;
      
      if (this.useDatabase) {
        this.logger.info("VenueManager: Using database storage", "DATABASE");
      } else {
        this.logger.info("VenueManager: Using in-memory storage", "DATABASE");
      }
    } catch (error) {
      this.logger.error(`VenueManager: Database check failed: ${error.message}`, "DATABASE");
      this.useDatabase = false;
    }
  }
  
  async createNewVenue(name, type, city) {
    const playerId = this.game.state.player.id;
    if (!playerId) {
      this.logger.error("Cannot create venue: Player ID not available", "VENUE");
      return null;
    }

    const venueData = {
      name,
      type,
      city,
      size: 'small',
      layout: this.layoutGenerator.generateVenueLayout(type, 'small'),
      settings: {
        openingHour: this.getDefaultOpeningHour(type),
        closingHour: this.getDefaultClosingHour(type),
        musicVolume: this.getDefaultMusicVolume(type),
        lightingLevel: this.getDefaultLightingLevel(type),
        entranceFee: 0,
        customerCapacity: VENUE_SIZES.small.capacity,
        decorationLevel: 1,
        cleaningSchedule: 'daily',
      },
      stats: {
        popularity: 10,
        cleanliness: 100,
        atmosphere: 50,
        serviceQuality: 50,
        totalCustomersServed: 0,
        customerSatisfaction: 50,
        peakHourCapacity: 0,
        lastHealthInspection: null,
        healthInspectionScore: 0
      },
      licences: {
        alcohol: type !== 'Fast Food',
        food: type === 'Restaurant' || type === 'Fast Food',
        music: type === 'Nightclub' || type === 'Bar',
        gambling: false
      }
    };

    const venue = await withDatabaseFallback(
      this.game,
      'venueService',
      'createNewVenue',
      [venueData, playerId],
      () => this.venueCreator.createNewVenue(name, type, city)
    );

    if (!venue) {
      this.logger.error("Failed to create venue.", "VENUE");
      return null;
    }

    if (!this.game.state.player.venues) {
      this.game.state.player.venues = [];
    }
    this.game.state.player.venues.push(venue);

    await withDatabaseFallback(
        this.game,
        'settings',
        'setSetting',
        ['current_venue_id', venue.id, 'game'],
        () => { /* no-op for fallback */ }
    );

    this.game.state.currentVenue = venue;

    return venue;
  }
  
  async getVenue(venueId) {
    return await withDatabaseFallback(
      this.game,
      'venue',
      'getVenueById',
      [venueId],
      () => this.game.state.player.venues.find(v => v.id === venueId)
    );
  }
  
  getCurrentVenue() {
    return this.game.state.currentVenue;
  }
  
  async setCurrentVenue(venueId) {
    const venue = await this.getVenue(venueId);
    if (venue) {
      this.game.state.currentVenue = venue;

      await withDatabaseFallback(
        this.game,
        'settings',
        'setSetting',
        ['current_venue_id', venueId, 'game'],
        () => { /* no-op for fallback */ }
      );

      return true;
    }
    return false;
  }
  
  async updateVenue(venue) {
    // Check if the venue is open based on time
    const isOpeningHours = this.isVenueOpen(venue);
    
    if (isOpeningHours) {
      // Generate new customers during opening hours
      if (this.game.customerManager) {
        this.game.customerManager.generateCustomers(venue);
      }
    }
    
    // Update venue stats
    await this.updateVenueStats(venue);
    
    // If using database, save changes back to database periodically
    if (Math.random() < 0.05) { // 5% chance each update to reduce database load
      await withDatabaseFallback(
        this.game,
        'venue',
        'updateVenue',
        [venue.id, { stats: venue.stats, settings: venue.settings }],
        () => { /* no-op for fallback */ }
      );
    }
  }
  
  isVenueOpen(venue) {
    const currentHour = this.game.timeManager ? 
                        this.game.timeManager.getGameTime().hour : 12;
    
    // Handle venues that close after midnight
    if (venue.settings.closingHour < venue.settings.openingHour) {
      return currentHour >= venue.settings.openingHour || currentHour < venue.settings.closingHour;
    } else {
      return currentHour >= venue.settings.openingHour && currentHour < venue.settings.closingHour;
    }
  }
  
  async updateVenueStats(venue) {
    // Gradually reduce cleanliness based on customer count
    const customerCount = this.game.customerManager ? 
                         this.game.customerManager.getCurrentCustomerCount() : 0;
    
    // Cleanliness decreases faster with more customers
    const cleanlinessReduction = customerCount * 0.01;
    venue.stats.cleanliness = Math.max(0, venue.stats.cleanliness - cleanlinessReduction);
    
    // Service quality depends on staff-to-customer ratio
    const staffCount = venue.staff.length;
    const staffToCustomerRatio = staffCount / Math.max(1, customerCount);
    
    // Ideal ratio is about 1:5, adjust service quality accordingly
    if (staffToCustomerRatio >= 0.2) {
      // Good ratio - slowly improve service quality
      venue.stats.serviceQuality = Math.min(100, venue.stats.serviceQuality + 0.05);
    } else if (staffToCustomerRatio < 0.1) {
      // Poor ratio - quickly reduce service quality
      venue.stats.serviceQuality = Math.max(0, venue.stats.serviceQuality - 0.2);
    } else {
      // Medium ratio - slowly reduce service quality
      venue.stats.serviceQuality = Math.max(0, venue.stats.serviceQuality - 0.05);
    }
    
    // Atmosphere depends on music, lighting, cleanliness and customer density
    const musicFactor = venue.settings.musicVolume / 100;
    const lightingFactor = venue.settings.lightingLevel / 100;
    const cleanlinessFactor = venue.stats.cleanliness / 100;
    
    // Calculate customer density (ideal is around 70% capacity)
    const capacity = venue.settings.customerCapacity;
    const density = customerCount / capacity;
    let densityFactor;
    
    if (density <= 0.1) {
      // Too empty
      densityFactor = 0.3;
    } else if (density <= 0.4) {
      // A bit quiet
      densityFactor = 0.7;
    } else if (density <= 0.8) {
      // Ideal crowd
      densityFactor = 1.0;
    } else if (density <= 1.0) {
      // Getting crowded
      densityFactor = 0.9;
    } else {
      // Overcrowded
      densityFactor = 0.6;
    }
    
    // Calculate atmosphere as weighted average of factors
    const targetAtmosphere = (
      (musicFactor * 0.3) + 
      (lightingFactor * 0.2) + 
      (cleanlinessFactor * 0.2) + 
      (densityFactor * 0.3)
    ) * 100;
    
    // Atmosphere changes gradually
    if (targetAtmosphere > venue.stats.atmosphere) {
      venue.stats.atmosphere = Math.min(100, venue.stats.atmosphere + 0.1);
    } else if (targetAtmosphere < venue.stats.atmosphere) {
      venue.stats.atmosphere = Math.max(0, venue.stats.atmosphere - 0.1);
    }
    
    // Popularity gradually gravitates towards a combination of service, atmosphere and customer satisfaction
    const targetPopularity = (
      (venue.stats.serviceQuality * 0.4) +
      (venue.stats.atmosphere * 0.3) +
      (venue.stats.customerSatisfaction * 0.3)
    ) / 100 * 100;
    
    // Popularity changes very slowly
    if (targetPopularity > venue.stats.popularity) {
      venue.stats.popularity = Math.min(100, venue.stats.popularity + 0.02);
    } else if (targetPopularity < venue.stats.popularity) {
      venue.stats.popularity = Math.max(0, venue.stats.popularity - 0.02);
    }
  }
  
  // Default settings methods to match Game.js
  getDefaultOpeningHour(venueType) {
    switch(venueType) {
      case 'Restaurant': return 11; // Opens for lunch
      case 'Fast Food': return 10; // Early opening
      case 'Nightclub': return 20; // Evening opening
      case 'Bar': return 16; // Late afternoon
      default: return 10;
    }
  }
  
  getDefaultClosingHour(venueType) {
    switch(venueType) {
      case 'Restaurant': return 23; // Closes after dinner
      case 'Fast Food': return 22; // Earlier closing
      case 'Nightclub': return 4; // Very late closing (next day)
      case 'Bar': return 2; // Late closing (next day)
      default: return 22;
    }
  }
  
  getDefaultMusicVolume(venueType) {
    switch(venueType) {
      case 'Restaurant': return 30; // Quiet background music
      case 'Fast Food': return 40; // Moderate background music
      case 'Nightclub': return 80; // Loud music
      case 'Bar': return 60; // Moderate-loud music
      default: return 50;
    }
  }
  
  getDefaultLightingLevel(venueType) {
    switch(venueType) {
      case 'Restaurant': return 70; // Well-lit
      case 'Fast Food': return 90; // Very bright
      case 'Nightclub': return 30; // Dim lighting
      case 'Bar': return 50; // Moderate lighting
      default: return 60;
    }
  }
  
  // Delegate to VenueService/VenueUpgrader based on database availability
  async upgradeVenueSize(venueId) {
    const venue = await this.getVenue(venueId);
    if (!venue) {
      this.logger.error(`Venue with ID ${venueId} not found for upgrade`, 'VENUE');
      return false;
    }

    let newSize;
    if (venue.size === 'small') {
      newSize = 'medium';
    } else if (venue.size === 'medium') {
      newSize = 'large';
    } else {
      this.logger.warning("This venue is already at maximum size.", 'VENUE');
      return false;
    }

    const result = await withDatabaseFallback(
      this.game,
      'venueService',
      'upgradeVenueSize',
      [venueId, newSize],
      () => this.venueUpgrader.upgradeVenueSize(venueId)
    );

    if (result && result.success) {
      // Update in-memory venue
      const updatedVenue = await this.getVenue(venueId);

      // If this is the current venue, update game state
      if (this.game.state.currentVenue && this.game.state.currentVenue.id === venueId) {
        this.game.state.currentVenue = updatedVenue;
      }

      // Update venue in player's venues list
      const venueIndex = this.game.state.player.venues.findIndex(v => v.id === venueId);
      if (venueIndex !== -1) {
        this.game.state.player.venues[venueIndex] = updatedVenue;
      }

      this.logger.success(result.message, 'VENUE');
      return true;
    }
    return false;
  }
  
  async setVenueName(venueId, newName) {
    const result = await withDatabaseFallback(
      this.game,
      'venueService',
      'renameVenue',
      [venueId, newName],
      () => this.venueUpgrader.setVenueName(venueId, newName)
    );

    if (result) {
      const updatedVenue = await this.getVenue(venueId);
      if (this.game.state.currentVenue && this.game.state.currentVenue.id === venueId) {
        this.game.state.currentVenue = updatedVenue;
      }
      const venueIndex = this.game.state.player.venues.findIndex(v => v.id === venueId);
      if (venueIndex !== -1) {
        this.game.state.player.venues[venueIndex] = updatedVenue;
      }
      this.logger.success(`Venue renamed to "${newName}"`, 'VENUE');
      return true;
    }
    return false;
  }
  
  async setVenueHours(venueId, openingHour, closingHour) {
    const result = await withDatabaseFallback(
      this.game,
      'venueService',
      'setVenueHours',
      [venueId, openingHour, closingHour],
      () => this.venueUpgrader.setVenueHours(venueId, openingHour, closingHour)
    );

    if (result && result.success) {
      const updatedVenue = await this.getVenue(venueId);
      if (this.game.state.currentVenue && this.game.state.currentVenue.id === venueId) {
        this.game.state.currentVenue = updatedVenue;
      }
      const venueIndex = this.game.state.player.venues.findIndex(v => v.id === venueId);
      if (venueIndex !== -1) {
        this.game.state.player.venues[venueIndex] = updatedVenue;
      }
      this.logger.success(result.message, 'VENUE');
      return true;
    }
    return false;
  }
  
  async setMusicVolume(venueId, volume) {
    const result = await withDatabaseFallback(
      this.game,
      'venueService',
      'setMusicVolume',
      [venueId, volume],
      () => this.venueUpgrader.setMusicVolume(venueId, volume)
    );

    if (result && result.success) {
      const updatedVenue = await this.getVenue(venueId);
      if (this.game.state.currentVenue && this.game.state.currentVenue.id === venueId) {
        this.game.state.currentVenue = updatedVenue;
      }
      const venueIndex = this.game.state.player.venues.findIndex(v => v.id === venueId);
      if (venueIndex !== -1) {
        this.game.state.player.venues[venueIndex] = updatedVenue;
      }
      this.logger.success(result.message, 'VENUE');
      if (result.warning) {
        this.logger.warning(result.warning, 'VENUE');
      }
      return true;
    }
    return false;
  }
  
  async setLightingLevel(venueId, level) {
    const result = await withDatabaseFallback(
      this.game,
      'venueService',
      'setLightingLevel',
      [venueId, level],
      () => this.venueUpgrader.setLightingLevel(venueId, level)
    );

    if (result && result.success) {
      const updatedVenue = await this.getVenue(venueId);
      if (this.game.state.currentVenue && this.game.state.currentVenue.id === venueId) {
        this.game.state.currentVenue = updatedVenue;
      }
      const venueIndex = this.game.state.player.venues.findIndex(v => v.id === venueId);
      if (venueIndex !== -1) {
        this.game.state.player.venues[venueIndex] = updatedVenue;
      }
      this.logger.success(result.message, 'VENUE');
      return true;
    }
    return false;
  }
  
  async setEntranceFee(venueId, fee) {
    const result = await withDatabaseFallback(
      this.game,
      'venueService',
      'setEntranceFee',
      [venueId, fee],
      () => this.venueUpgrader.setEntranceFee(venueId, fee)
    );

    if (result && result.success) {
      const updatedVenue = await this.getVenue(venueId);
      if (this.game.state.currentVenue && this.game.state.currentVenue.id === venueId) {
        this.game.state.currentVenue = updatedVenue;
      }
      const venueIndex = this.game.state.player.venues.findIndex(v => v.id === venueId);
      if (venueIndex !== -1) {
        this.game.state.player.venues[venueIndex] = updatedVenue;
      }
      this.logger.success(result.message, 'VENUE');
      if (result.warning) {
        this.logger.warning(result.warning, 'VENUE');
      }
      return true;
    }
    return false;
  }
  
  async cleanVenue(venueId) {
    const result = await withDatabaseFallback(
      this.game,
      'venueService',
      'cleanVenue',
      [venueId],
      () => this.venueUpgrader.cleanVenue(venueId)
    );

    if (result && result.success) {
      const updatedVenue = await this.getVenue(venueId);
      if (this.game.state.currentVenue && this.game.state.currentVenue.id === venueId) {
        this.game.state.currentVenue = updatedVenue;
      }
      const venueIndex = this.game.state.player.venues.findIndex(v => v.id === venueId);
      if (venueIndex !== -1) {
        this.game.state.player.venues[venueIndex] = updatedVenue;
      }
      if (result.cost > 0) {
        this.game.state.player.cash -= result.cost;
      }
      this.logger.success(result.message, 'VENUE');
      return true;
    }
    return false;
  }
  
  async sellVenue(venueId) {
    const result = await withDatabaseFallback(
      this.game,
      'venueService',
      'sellVenue',
      [venueId, this.game.state.player.id],
      () => this.venueUpgrader.sellVenue(venueId)
    );

    if (result && result.success) {
      this.game.state.player.cash += result.saleValue;
      const venueIndex = this.game.state.player.venues.findIndex(v => v.id === venueId);
      if (venueIndex !== -1) {
        this.game.state.player.venues.splice(venueIndex, 1);
      }
      if (this.game.state.currentVenue && this.game.state.currentVenue.id === venueId) {
        this.game.state.currentVenue = this.game.state.player.venues.length > 0 ?
                                      this.game.state.player.venues[0] : null;
        if (this.game.state.currentVenue) {
          await this.game.dbAPI.settings.setSetting('current_venue_id', this.game.state.currentVenue.id, 'game');
        } else {
          await this.game.dbAPI.settings.setSetting('current_venue_id', null, 'game');
        }
      }
      this.logger.success(result.message, 'VENUE');
      return true;
    }
    return false;
  }
  
  // VenueReport - new feature using database capabilities
  async getVenueReport(venueId) {
    try {
      if (this.useDatabase) {
        const report = await this.game.dbAPI.venueService.getVenueReport(venueId);
        return report;
      } else {
        // Basic report for in-memory mode
        const venue = await this.getVenue(venueId);
        if (!venue) return null;
        
        return {
          venue,
          staff: {
            count: venue.staff.length,
            totalWages: 0 // Would require staffManager integration
          },
          inventory: {
            summary: { totalValue: 0 }, // Would require inventoryManager integration
            lowStock: [],
            maintenance: []
          },
          finances: {
            summary: {
              totalRevenue: venue.finances.monthlyRevenue,
              totalExpense: venue.finances.monthlyExpenses,
              netIncome: venue.finances.monthlyRevenue - venue.finances.monthlyExpenses
            },
            trend: []
          },
          timestamp: new Date().toISOString()
        };
      }
    } catch (error) {
      this.logger.error(`Error generating venue report for ${venueId}: ${error.message}`, 'VENUE');
      return null;
    }
  }
}

module.exports = VenueManager;