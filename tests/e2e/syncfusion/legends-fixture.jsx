import React from 'react';
import { createRoot } from 'react-dom/client';
import VenueAvailabilityCalendar from '../../../src/components/calendar/VenueAvailabilityCalendar.jsx';
import '../../../src/styles/global.css';

createRoot(document.getElementById('root')).render(<main><VenueAvailabilityCalendar /></main>);

