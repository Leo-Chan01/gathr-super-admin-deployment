import React from "react";
import BadgeCatalog from "../components/badges/BadgeCatalog";
import styles from "../reports/Reports.module.css";

const BadgesPage = () => {
  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>Badges</h1>
        <p className={styles.subtitle}>
          Manage the badges people buy to tip a post&apos;s author: artwork,
          name, price and availability.
        </p>
      </header>

      <BadgeCatalog />
    </div>
  );
};

export default BadgesPage;
