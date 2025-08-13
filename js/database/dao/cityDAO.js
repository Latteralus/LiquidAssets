// js/database/dao/cityDAO.js
const { DatabaseManager } = require('../databaseManager');
const { createLogger } = require('../../utils/logger');

class CityDAO {
  constructor() {
    this.db = DatabaseManager.getInstance();
    this.logger = createLogger();
  }

  async getCityByName(cityName) {
    try {
      const record = await this.db.get(
        'SELECT * FROM cities WHERE name = ?',
        [cityName]
      );
      return record ? this.mapRecordToCity(record) : null;
    } catch (error) {
      this.logger.error(`Error retrieving city ${cityName}: ${error.message}`, 'DATABASE');
      throw error;
    }
  }

  async getAllCities() {
    try {
      const records = await this.db.query('SELECT * FROM cities');
      return records.map(record => this.mapRecordToCity(record));
    } catch (error) {
      this.logger.error(`Error retrieving all cities: ${error.message}`, 'DATABASE');
      throw error;
    }
  }

  async updateCity(cityName, cityData) {
    try {
      const city = await this.getCityByName(cityName);
      if (!city) {
        throw new Error(`City ${cityName} not found`);
      }

      const updateData = {
        updated_at: new Date().toISOString()
      };

      if (cityData.population) updateData.population = cityData.population;
      if (cityData.popularity) updateData.popularity = cityData.popularity;
      if (cityData.economy) updateData.economy = cityData.economy;
      if (cityData.regulations) updateData.regulations = JSON.stringify(cityData.regulations);
      if (cityData.trends) updateData.trends = JSON.stringify(cityData.trends);

      return await this.db.update('cities', city.id, updateData);
    } catch (error) {
      this.logger.error(`Error updating city ${cityName}: ${error.message}`, 'DATABASE');
      throw error;
    }
  }

  mapRecordToCity(record) {
    return {
      id: record.id,
      name: record.name,
      country: record.country,
      population: record.population,
      popularity: record.popularity,
      economy: record.economy,
      regulations: JSON.parse(record.regulations || '{}'),
      trends: JSON.parse(record.trends || '[]'),
      createdAt: record.created_at,
      updatedAt: record.updated_at
    };
  }
}

module.exports = CityDAO;
