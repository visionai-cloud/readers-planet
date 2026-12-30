import type { DeliveryZones } from '@rp/shared/checkout';
import { deliveryDays, zonePlaces, zoneRate } from '@/lib/delivery';
import styles from './zone-parcels.module.css';

type Zones = DeliveryZones['zones'];

/**
 * A parcel for every delivery zone, where it goes and how long it takes on its label. A zone's name is for staff only:
 * shoppers see its cities.
 */
export function ZoneParcels({ zones }: { zones: Zones }) {
  return (
    <>
      <ul aria-label="Delivery times" className={styles.row}>
        {zones.map((zone) => (
          <li key={zone.name} className={styles.parcel}>
            <div className={styles.label}>
              <span className={styles.stamp} />
              <span className={styles.to}>{zonePlaces(zone, zones.length)}</span>
              <span className={styles.days}>Usually {deliveryDays(zone.etaMinDays, zone.etaMaxDays)}</span>
              <span className={styles.note}>for books in stock</span>
            </div>
          </li>
        ))}
      </ul>
      {/* Phones: the rates are on the label too, instead of a table. */}
      <ul aria-label="Delivery rates" className={styles.pile}>
        {zones.map((zone) => (
          <li key={zone.name} className={styles.parcel}>
            <div className={styles.label}>
              <span className={styles.stamp} />
              <h2 className={styles.to}>{zonePlaces(zone, zones.length)}</h2>
              <dl>
                <dt>Delivery</dt>
                <dd className="tabular-nums">{zoneRate(zone)}</dd>
                <dt>Arrives</dt>
                <dd>Usually {deliveryDays(zone.etaMinDays, zone.etaMaxDays)} for books in stock</dd>
                <dt>Paying</dt>
                <dd>{zone.codAllowed ? 'Cash on delivery, or bank transfer' : 'Bank transfer, before we send it'}</dd>
              </dl>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
