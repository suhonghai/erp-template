package com.iflytek.skillhub.domain.masterdata;

import com.iflytek.skillhub.domain.system.SysStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;

/**
 * Master data record describing an external business partner (customer or supplier).
 */
@Entity
@Table(name = "sys_md_partner")
public class SysMdPartner {

    /** Partner type: customer. */
    public static final String TYPE_CUSTOMER = "C";

    /** Partner type: supplier. */
    public static final String TYPE_SUPPLIER = "S";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "partner_code", nullable = false, length = 64)
    private String partnerCode;

    @Column(name = "partner_name", nullable = false, length = 128)
    private String partnerName;

    @Column(name = "partner_type", nullable = false, length = 16)
    private String partnerType;

    @Column(length = 64)
    private String contact;

    @Column(length = 32)
    private String phone;

    @Column(length = 128)
    private String email;

    @Column(length = 256)
    private String address;

    @Column(name = "tax_no", length = 64)
    private String taxNo;

    @Column(name = "credit_limit", nullable = false, precision = 18, scale = 2)
    private BigDecimal creditLimit = BigDecimal.ZERO;

    @Column(nullable = false, length = 16)
    private String status = SysStatus.ENABLED;

    @Column(length = 512)
    private String remark;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SysMdPartner() {
    }

    public SysMdPartner(String partnerCode, String partnerName, String partnerType, String contact, String phone,
                         String email, String address, String taxNo, BigDecimal creditLimit, String status,
                         String remark) {
        this.partnerCode = partnerCode;
        this.partnerName = partnerName;
        this.partnerType = partnerType;
        this.contact = contact;
        this.phone = phone;
        this.email = email;
        this.address = address;
        this.taxNo = taxNo;
        this.creditLimit = creditLimit == null ? BigDecimal.ZERO : creditLimit;
        this.status = status == null || status.isBlank() ? SysStatus.ENABLED : status;
        this.remark = remark;
    }

    @PrePersist
    void prePersist() {
        this.createdAt = Instant.now(Clock.systemUTC());
        this.updatedAt = this.createdAt;
    }

    @PreUpdate
    void preUpdate() {
        this.updatedAt = Instant.now(Clock.systemUTC());
    }

    public Long getId() {
        return id;
    }

    public String getPartnerCode() {
        return partnerCode;
    }

    public void setPartnerCode(String partnerCode) {
        this.partnerCode = partnerCode;
    }

    public String getPartnerName() {
        return partnerName;
    }

    public void setPartnerName(String partnerName) {
        this.partnerName = partnerName;
    }

    public String getPartnerType() {
        return partnerType;
    }

    public void setPartnerType(String partnerType) {
        this.partnerType = partnerType;
    }

    public String getContact() {
        return contact;
    }

    public void setContact(String contact) {
        this.contact = contact;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
    }

    public String getTaxNo() {
        return taxNo;
    }

    public void setTaxNo(String taxNo) {
        this.taxNo = taxNo;
    }

    public BigDecimal getCreditLimit() {
        return creditLimit;
    }

    public void setCreditLimit(BigDecimal creditLimit) {
        this.creditLimit = creditLimit == null ? BigDecimal.ZERO : creditLimit;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status == null || status.isBlank() ? SysStatus.ENABLED : status;
    }

    public String getRemark() {
        return remark;
    }

    public void setRemark(String remark) {
        this.remark = remark;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
