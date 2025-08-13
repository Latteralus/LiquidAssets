// js/database/dao/index.js
const VenueDAO = require('./venueDAO');
const StaffDAO = require('./staffDAO');
const CustomerDAO = require('./customerDAO');
const TransactionDAO = require('./transactionDAO');
const InventoryDAO = require('./inventoryDAO');
const SettingsDAO = require('./settingsDAO');
const CityDAO = require('./cityDAO');
const EventDAO = require('./eventDAO');
const ReportDAO = require('./reportDAO');

module.exports = {
  VenueDAO,
  StaffDAO,
  CustomerDAO,
  TransactionDAO,
  InventoryDAO,
  SettingsDAO,
  CityDAO,
  EventDAO,
  ReportDAO
};